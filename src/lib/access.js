import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ACCESS_COOKIE_NAME = "chronolog_access";
const ACCESS_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getConfiguredPasscode() {
  const val = process.env.ACCESS_PASSCODE;
  return typeof val === "string" && val.length > 0 ? val : null;
}

function getSigningKey(passcode) {
  return process.env.SESSION_SECRET || passcode;
}

function signAccessToken(passcode) {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + ACCESS_TTL_SECONDS * 1000 })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningKey(passcode))
    .update(`access:${passcode}:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAccessToken(token, passcode) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getSigningKey(passcode))
    .update(`access:${passcode}:${payload}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Boolean(parsed.exp && Date.now() < parsed.exp);
  } catch {
    return false;
  }
}

export function isAccessGateEnabled() {
  return Boolean(getConfiguredPasscode());
}

export function verifyPasscode(input) {
  const expected = getConfiguredPasscode();
  if (!expected) return true;
  if (typeof input !== "string" || input.length === 0) return false;

  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function isAccessCookieValid() {
  const passcode = getConfiguredPasscode();
  if (!passcode) return true;

  try {
    const store = await cookies();
    const token = store.get(ACCESS_COOKIE_NAME)?.value;
    return verifyAccessToken(token, passcode);
  } catch {
    return false;
  }
}

export async function isAccessBlocked() {
  return !(await isAccessCookieValid());
}

export function attachAccessCookie(response) {
  const passcode = getConfiguredPasscode();
  if (!passcode) return response;

  const token = signAccessToken(passcode);
  const isProd = process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TTL_SECONDS,
    secure: isProd,
  });
  return response;
}
