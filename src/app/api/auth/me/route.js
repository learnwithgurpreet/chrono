import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isAccessBlocked } from "@/lib/access";

export async function GET() {
  if (await isAccessBlocked()) {
    return NextResponse.json({ error: "Access passcode required." }, { status: 403 });
  }
  const user = await getSessionUser();
  return NextResponse.json({ user });
}
