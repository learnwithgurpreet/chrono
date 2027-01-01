import { NextResponse } from "next/server";
import { getDb, loadUserHistoryMap } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isAccessBlocked } from "@/lib/access";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  if (await isAccessBlocked()) {
    return NextResponse.json({ error: "Access passcode required." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to access your wearing history." },
      { status: 401 }
    );
  }

  try {
    const db = await getDb();
    const history = await loadUserHistoryMap(db, user.id);
    return NextResponse.json({ history });
  } catch (err) {
    console.error("GET history error:", err);
    return NextResponse.json({ error: "Database error while loading history." }, { status: 500 });
  }
}

export async function PUT(request) {
  if (await isAccessBlocked()) {
    return NextResponse.json({ error: "Access passcode required." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to log your wearing history." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const dateKey = String(body.dateKey || "").trim();
    const watchId = String(body.watchId || "").trim();
    const watchLabel = String(body.watchLabel || watchId).trim();

    if (!DATE_REGEX.test(dateKey) || !watchId) {
      return NextResponse.json(
        { error: "Valid dateKey and watchId are required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db.collection("history").updateOne(
      { userId: user.id, dateKey },
      {
        $set: {
          userId: user.id,
          dateKey,
          watchId,
          watchLabel,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );

    const history = await loadUserHistoryMap(db, user.id);
    return NextResponse.json({ history });
  } catch (err) {
    console.error("PUT history error:", err);
    return NextResponse.json({ error: "Database error while saving entry." }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (await isAccessBlocked()) {
    return NextResponse.json({ error: "Access passcode required." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to update your wearing history." },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const dateKey = (searchParams.get("date") || "").trim();
    if (!DATE_REGEX.test(dateKey)) {
      return NextResponse.json(
        { error: "Valid date query parameter is required." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db.collection("history").deleteOne({ userId: user.id, dateKey });
    const history = await loadUserHistoryMap(db, user.id);
    return NextResponse.json({ history });
  } catch (err) {
    console.error("DELETE history error:", err);
    return NextResponse.json({ error: "Database error while deleting entry." }, { status: 500 });
  }
}
