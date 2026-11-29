import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { auditEvents } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { audit, toOcsf } from "@/lib/audit";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") return new Response("Forbidden", { status: 403 });
  const db = await getDb();
  const rows = await db.select().from(auditEvents).orderBy(desc(auditEvents.time)).limit(10000);
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "audit.export", severity: "medium", details: { count: rows.length } });
  return new Response(JSON.stringify(rows.map(toOcsf), null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="lycans-audit-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
