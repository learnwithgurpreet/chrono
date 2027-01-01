import { NextResponse } from "next/server";
import { getDb, loadUserHistoryMap } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isAccessBlocked } from "@/lib/access";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request) {
  if (await isAccessBlocked()) {
    return NextResponse.json({ error: "Access passcode required." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to import wearing history." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const mode = body.mode === "replace" ? "replace" : "merge";
    const incoming = body.history;

    if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
      return NextResponse.json({ error: "Invalid history object." }, { status: 400 });
    }

    const entries = [];
    for (const [dateKey, entry] of Object.entries(incoming)) {
      if (!DATE_REGEX.test(dateKey) || !entry || typeof entry !== "object") continue;
      const watchId = String(entry.watchId || "").trim();
      if (!watchId) continue;
      entries.push({
        dateKey,
        watchId,
        watchLabel: String(entry.watchLabel || watchId).trim(),
        updatedAt:
          typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString(),
      });
    }

    if (entries.length === 0) {
      return NextResponse.json({ error: "No valid date entries found." }, { status: 400 });
    }

    const db = await getDb();
    const col = db.collection("history");

    if (mode === "replace") {
      await col.deleteMany({ userId: user.id });
    }

    const ops = entries.map((e) => ({
      updateOne: {
        filter: { userId: user.id, dateKey: e.dateKey },
        update: {
          $set: {
            userId: user.id,
            dateKey: e.dateKey,
            watchId: e.watchId,
            watchLabel: e.watchLabel,
            updatedAt: e.updatedAt,
          },
        },
        upsert: true,
      },
    }));

    await col.bulkWrite(ops);
    const history = await loadUserHistoryMap(db, user.id);
    return NextResponse.json({ history, importedCount: entries.length });
  } catch (err) {
    console.error("Import history error:", err);
    return NextResponse.json({ error: "Unable to import history right now." }, { status: 500 });
  }
}
