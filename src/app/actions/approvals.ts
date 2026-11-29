"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, tickets, users, workflows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { resumeRun } from "@/lib/workflows/engine";

export async function decideApproval(form: FormData) {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const id = Number(form.get("approvalId"));
  const decision = form.get("decision") === "approve" ? "approved" : "rejected";
  const comment = String(form.get("comment") ?? "").slice(0, 1000);
  const [a] = await db.select().from(approvals).where(eq(approvals.id, id));
  if (!a || a.status !== "pending") throw new Error("Approval not found or already decided.");
  if (a.approverRole === "admin" && user.role !== "admin") throw new Error("Only an admin can decide this approval.");

  // Four-eyes: you cannot approve your own request, unless you are the only staff member.
  if (a.requestedBy === user.id) {
    const staffCount = (await db.select({ id: users.id }).from(users).where(inArray(users.role, ["agent", "admin"]))).length;
    if (staffCount > 1) throw new Error("Someone else must approve your own request (four-eyes rule).");
  }

  await db.update(approvals).set({ status: decision, decidedBy: user.id, decidedAt: new Date(), comment }).where(eq(approvals.id, a.id));

  if (a.kind === "change") {
    await db
      .update(tickets)
      .set({ status: decision === "approved" ? "approved" : "rejected", updatedAt: new Date() })
      .where(and(eq(tickets.id, a.targetId), eq(tickets.type, "change")));
  } else if (a.kind === "workflow_publish") {
    const [wf] = await db.select().from(workflows).where(eq(workflows.id, a.targetId));
    if (wf && decision === "approved") {
      await db
        .update(workflows)
        .set({ status: "published", publishedBy: user.id, publishedAt: new Date(), publishedCode: wf.code, updatedAt: new Date() })
        .where(eq(workflows.id, wf.id));
    } else if (wf) {
      await db.update(workflows).set({ status: "draft", updatedAt: new Date() }).where(eq(workflows.id, wf.id));
    }
  } else if (a.kind === "workflow_run") {
    if (decision === "approved") await resumeRun(db, a.targetId, user.id, user.name);
    else {
      const { workflowRuns } = await import("@/db/schema");
      const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, a.targetId));
      await db.update(workflowRuns).set({ status: "rejected" }).where(eq(workflowRuns.id, a.targetId));
      if (run?.ticketId) await db.update(tickets).set({ status: "closed", resolvedAt: new Date(), updatedAt: new Date() }).where(eq(tickets.id, run.ticketId));
    }
  }

  await audit(db, {
    actorId: user.id,
    actorType: "user",
    actorLabel: user.email,
    action: `approval.${decision}`,
    targetType: a.kind,
    targetId: a.targetId,
    severity: "medium",
    details: { approvalId: a.id, comment },
  });
  revalidatePath("/home");
  revalidatePath("/changes");
  revalidatePath("/workflows");
}
