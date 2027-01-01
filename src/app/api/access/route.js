import { NextResponse } from "next/server";
import { attachAccessCookie, isAccessGateEnabled, verifyPasscode } from "@/lib/access";

export async function POST(request) {
  if (!isAccessGateEnabled()) {
    return NextResponse.json({ ok: true });
  }

  try {
    const body = await request.json();
    const passcode = String(body.passcode || "");

    if (!verifyPasscode(passcode)) {
      return NextResponse.json({ error: "Incorrect passcode. Please try again." }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true });
    return attachAccessCookie(res);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
