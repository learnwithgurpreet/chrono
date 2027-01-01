import { MongoClient } from "mongodb";

let cachedClientPromise = globalThis.__chronoMongoClientPromise || null;
let indexesEnsured = globalThis.__chronoMongoIndexesEnsured || false;

export async function getDb() {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
  if (!uri) {
    throw new Error("Missing MONGODB_URI environment variable.");
  }

  if (!cachedClientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 5 });
    cachedClientPromise = client.connect();
    globalThis.__chronoMongoClientPromise = cachedClientPromise;
  }

  const client = await cachedClientPromise;
  const dbName = process.env.MONGODB_DB || "chronolog";
  const db = client.db(dbName);

  if (!indexesEnsured) {
    await Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("history").createIndex({ userId: 1, dateKey: 1 }, { unique: true }),
    ]);
    indexesEnsured = true;
    globalThis.__chronoMongoIndexesEnsured = true;
  }

  return db;
}

export async function loadUserHistoryMap(db, userId) {
  const docs = await db
    .collection("history")
    .find({ userId })
    .sort({ dateKey: -1 })
    .toArray();

  const history = {};
  for (const doc of docs) {
    history[doc.dateKey] = {
      watchId: doc.watchId,
      watchLabel: doc.watchLabel,
      updatedAt: doc.updatedAt,
    };
  }
  return history;
}
