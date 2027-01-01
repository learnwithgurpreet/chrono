import watches from "@/data/watches.json";
import { isAccessCookieValid } from "@/lib/access";
import { getSessionUser } from "@/lib/auth";
import { getDb, loadUserHistoryMap } from "@/lib/db";
import AccessGate from "@/components/AccessGate";
import ChronoLogApp from "@/components/ChronoLogApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const hasAccess = await isAccessCookieValid();
  if (!hasAccess) {
    return <AccessGate />;
  }

  const initialUser = await getSessionUser();
  let initialHistory = {};

  if (initialUser) {
    try {
      const db = await getDb();
      initialHistory = await loadUserHistoryMap(db, initialUser.id);
    } catch {
      initialHistory = {};
    }
  }

  return (
    <ChronoLogApp
      watches={watches}
      initialUser={initialUser}
      initialHistory={initialHistory}
    />
  );
}
