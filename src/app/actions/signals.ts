"use server";
import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, signals, ticketComments, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { aiErrorMessage } from "@/lib/ai/client";
import { runSignalsAgent } from "@/lib/ai/signals";
import { slaDue, ticketNumber } from "@/lib/itsm";

export async function runSignalsNow(): Promise<{ message: string; ok: boolean }> {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  try {
    const r = await runSignalsAgent(db, { id: user.id, label: user.email });
    revalidatePath("/signals");
    return { ok: true, message: `Analysed ${r.analysed} open incidents. ${r.created} new signal${r.created === 1 ? "" : "s"}.` };
  } catch (err) {
    return { ok: false, message: aiErrorMessage(err) };
  }
}

export async function decideSignal(form: FormData) {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const id = Number(form.get("signalId"));
  const decision = String(form.get("decision"));
  const [s] = await db.select().from(signals).where(eq(signals.id, id));
  if (!s || s.status !== "new") throw new Error("Signal not found or already handled.");

  if (decision === "approve") {
    if (s.severity === "critical" && user.role !== "admin") throw new Error("Critical signals need an admin to approve.");
    const related = await db.select().from(tickets).where(inArray(tickets.id, s.ticketIds));
    const priority = s.severity === "critical" ? "p1" : s.severity === "high" ? "p2" : "p3";
    const [problem] = await db
      .insert(tickets)
      .values({
        type: "problem",
        title: s.title,
        description: `${s.summary}\n\nProposed fix (from Signals agent):\n${s.proposedFix}\n\nRollback plan:\n${s.rollbackPlan}`,
        category: related[0]?.category ?? "General",
        assignmentGroup: related[0]?.assignmentGroup ?? "Service Desk",
        priority,
        requesterId: user.id,
        assigneeId: user.id,
        status: "in_progress",
        slaDueAt: slaDue("problem", priority),
      })
      .returning();
    for (const t of related) {
      await db.update(tickets).set({ problemId: problem.id, updatedAt: new Date() }).where(eq(tickets.id, t.id));
      await db.insert(ticketComments).values({
        ticketId: t.id,
        body: `We've identified a wider issue affecting several people (${ticketNumber(problem)}) and a fix is under way. We'll update you here.`,
        authorLabel: "Lycans Assistant",
        isAi: true,
      });
    }
    await db.insert(approvals).values({
      kind: "signal_fix",
      targetId: s.id,
      title: s.title,
      approverRole: "agent",
      status: "approved",
      decidedBy: user.id,
      decidedAt: new Date(),
    });
    await db.update(signals).set({ status: "approved", problemTicketId: problem.id }).where(eq(signals.id, s.id));
  } else {
    await db.update(signals).set({ status: decision === "false_positive" ? "false_positive" : "rejected" }).where(eq(signals.id, s.id));
  }
  await audit(db, {
    actorId: user.id,
    actorType: "user",
    actorLabel: user.email,
    action: `signal.${decision}`,
    targetType: "signal",
    targetId: s.id,
    severity: "medium",
  });
  revalidatePath("/signals");
}
