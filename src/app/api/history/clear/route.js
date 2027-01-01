import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to clear wearing history." },
      { status: 401 }
    );
  }

  try {
    const db = await getDb();
    await db.collection("history").deleteMany({ userId: user.id });
    return NextResponse.json({ history: {} });
  } catch (err) {
    console.error("Clear history error:", err);
    return NextResponse.json({ error: "Unable to clear history right now." }, { status: 500 });
  }
}
