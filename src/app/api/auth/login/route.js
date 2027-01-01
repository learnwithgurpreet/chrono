import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { attachSessionCookie, verifyPassword } from "@/lib/auth";

export async function POST(request) {
  try {
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Please enter both email and password." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const user = await db.collection("users").findOne({ email });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const res = NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email },
    });
    return attachSessionCookie(res, user);
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
