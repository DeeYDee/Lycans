import "server-only";
import { headers } from "next/headers";
import type { DB } from "@/db";
import { auditEvents } from "@/db/schema";

export type AuditInput = {
  actorId?: number | null;
  actorType: "user" | "ai" | "system";
  actorLabel?: string;
  action: string;
  targetType?: string;
  targetId?: string | number;
  outcome?: "success" | "failure";
  severity?: "info" | "low" | "medium" | "high";
  details?: Record<string, unknown>;
};

async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  } catch {
    return "";
  }
}

export async function audit(db: DB, e: AuditInput): Promise<void> {
  await db.insert(auditEvents).values({
    actorId: e.actorId ?? null,
    actorType: e.actorType,
    actorLabel: e.actorLabel ?? "",
    action: e.action,
    targetType: e.targetType ?? "",
    targetId: e.targetId === undefined ? "" : String(e.targetId),
    outcome: e.outcome ?? "success",
    severity: e.severity ?? "info",
    details: e.details ?? {},
    ip: await clientIp(),
  });
}

// Map an audit row to an OCSF (Open Cybersecurity Schema Framework) style event
// so it can be streamed to a SIEM.
export function toOcsf(row: typeof auditEvents.$inferSelect) {
  const isAuth = row.action.startsWith("auth.");
  const severityId = { info: 1, low: 2, medium: 3, high: 4 }[row.severity];
  return {
    class_uid: isAuth ? 3002 : 6003, // Authentication | API Activity
    class_name: isAuth ? "Authentication" : "API Activity",
    category_uid: isAuth ? 3 : 6,
    activity_name: row.action,
    time: row.time.getTime(),
    severity_id: severityId,
    status: row.outcome === "success" ? "Success" : "Failure",
    status_id: row.outcome === "success" ? 1 : 2,
    actor: {
      user: { uid: row.actorId ? String(row.actorId) : undefined, name: row.actorLabel, type: row.actorType },
    },
    src_endpoint: { ip: row.ip || undefined },
    resources: row.targetType ? [{ type: row.targetType, uid: row.targetId }] : [],
    unmapped: row.details,
    metadata: { product: { name: "Lycans.ai", vendor_name: "Lycans" }, version: "1.1.0", uid: String(row.id) },
  };
}
