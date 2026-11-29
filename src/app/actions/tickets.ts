"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, ticketComments, tickets, workflows, type Priority, type TicketType } from "@/db/schema";
import { requireUser, isStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ASSIGNMENT_GROUPS, PRIORITIES, STATUSES, TICKET_TYPES, slaDue, ticketNumber } from "@/lib/itsm";
import { triageTicket } from "@/lib/ai/triage";
import { suggestForTicket, type CopilotSuggestion } from "@/lib/ai/copilot";
import { aiEnabled, aiErrorMessage } from "@/lib/ai/client";
import { runWorkflow, type RunResult } from "@/lib/workflows/engine";

const str = (f: FormData, k: string, max = 5000) => String(f.get(k) ?? "").trim().slice(0, max);

function scheduleTriage(ticketId: number) {
  if (!aiEnabled()) return;
  after(async () => {
    try {
      const db = await getDb();
      await triageTicket(db, ticketId);
    } catch (err) {
      console.error("triage failed", err);
    }
  });
}

export async function createTicket(form: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const staff = isStaff(user);
  const type = (staff && TICKET_TYPES.includes(str(form, "type") as TicketType) ? str(form, "type") : "incident") as TicketType;
  const priority = (staff && PRIORITIES.includes(str(form, "priority") as Priority) ? str(form, "priority") : "p3") as Priority;
  const title = str(form, "title", 200);
  if (!title) throw new Error("Title is required");
  const [t] = await db
    .insert(tickets)
    .values({
      type: staff ? type : (str(form, "kind") === "request" ? "request" : "incident"),
      priority,
      title,
      description: str(form, "description"),
      category: str(form, "category", 60) || "General",
      assignmentGroup: staff && ASSIGNMENT_GROUPS.includes(str(form, "group")) ? str(form, "group") : "Service Desk",
      requesterId: user.id,
      channel: "web",
      status: type === "change" ? "draft" : "new",
      risk: type === "change" ? str(form, "risk", 20) || "medium" : null,
      rollbackPlan: type === "change" ? str(form, "rollback") : null,
      plannedStart: type === "change" && str(form, "start") ? new Date(str(form, "start")) : null,
      plannedEnd: type === "change" && str(form, "end") ? new Date(str(form, "end")) : null,
      slaDueAt: slaDue(type, priority),
    })
    .returning();
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "ticket.create", targetType: "ticket", targetId: t.id, details: { type: t.type } });
  if (t.type === "incident" || t.type === "request") scheduleTriage(t.id);
  redirect(staff ? `/desk/${t.id}` : `/portal/requests/${t.id}`);
}

async function loadForUser(id: number) {
  const user = await requireUser();
  const db = await getDb();
  const [t] = await db.select().from(tickets).where(eq(tickets.id, id));
  if (!t) throw new Error("Not found");
  if (!isStaff(user) && t.requesterId !== user.id) throw new Error("Not allowed");
  return { user, db, t };
}

export async function addComment(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  const body = str(form, "body", 10000);
  if (!body) return;
  const internal = isStaff(user) && form.get("internal") === "on";
  await db.insert(ticketComments).values({ ticketId: t.id, authorId: user.id, authorLabel: user.name, body, internal });
  const patch: Partial<typeof tickets.$inferInsert> = { updatedAt: new Date() };
  if (isStaff(user) && !internal && t.status === "new") patch.status = "in_progress";
  if (isStaff(user) && !t.assigneeId) patch.assigneeId = user.id;
  await db.update(tickets).set(patch).where(eq(tickets.id, t.id));
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: internal ? "ticket.note" : "ticket.comment", targetType: "ticket", targetId: t.id });
  revalidatePath(`/desk/${t.id}`);
  revalidatePath(`/portal/requests/${t.id}`);
}

export async function updateTicket(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user)) throw new Error("Not allowed");
  const status = str(form, "status");
  const priority = str(form, "priority") as Priority;
  const group = str(form, "group");
  const assignee = str(form, "assigneeId");
  const patch: Partial<typeof tickets.$inferInsert> = { updatedAt: new Date() };
  if (status && STATUSES[t.type].includes(status) && status !== t.status) {
    if (t.type === "change" && ["approved", "scheduled", "implemented"].includes(status)) {
      const [ok] = await db.select().from(approvals).where(and(eq(approvals.kind, "change"), eq(approvals.targetId, t.id), eq(approvals.status, "approved")));
      if (!ok) throw new Error("This change needs CAB approval first.");
    }
    patch.status = status;
    if (status === "resolved" || status === "closed" || status === "implemented") patch.resolvedAt = t.resolvedAt ?? new Date();
    else patch.resolvedAt = null;
  }
  if (PRIORITIES.includes(priority) && priority !== t.priority) {
    patch.priority = priority;
    patch.slaDueAt = slaDue(t.type, priority, t.createdAt);
  }
  if (ASSIGNMENT_GROUPS.includes(group)) patch.assignmentGroup = group;
  if (assignee) patch.assigneeId = assignee === "none" ? null : Number(assignee);
  await db.update(tickets).set(patch).where(eq(tickets.id, t.id));
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "ticket.update", targetType: "ticket", targetId: t.id, details: { ...patch, updatedAt: undefined } });
  revalidatePath(`/desk/${t.id}`);
}

export async function linkToProblem(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user)) throw new Error("Not allowed");
  const problemId = Number(form.get("problemId"));
  if (problemId) {
    const [p] = await db.select().from(tickets).where(and(eq(tickets.id, problemId), eq(tickets.type, "problem")));
    if (!p) throw new Error("Problem not found");
    await db.update(tickets).set({ problemId: p.id, updatedAt: new Date() }).where(eq(tickets.id, t.id));
  } else {
    const [p] = await db
      .insert(tickets)
      .values({
        type: "problem",
        title: `Problem: ${t.title}`,
        description: `Raised from ${ticketNumber(t)}.\n\n${t.description}`,
        category: t.category,
        assignmentGroup: t.assignmentGroup,
        priority: t.priority,
        requesterId: user.id,
        assigneeId: user.id,
        slaDueAt: slaDue("problem", t.priority),
      })
      .returning();
    await db.update(tickets).set({ problemId: p.id, updatedAt: new Date() }).where(eq(tickets.id, t.id));
  }
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "ticket.link_problem", targetType: "ticket", targetId: t.id });
  revalidatePath(`/desk/${t.id}`);
}

export async function raiseChangeFromProblem(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user) || t.type !== "problem") throw new Error("Not allowed");
  const [c] = await db
    .insert(tickets)
    .values({
      type: "change",
      title: `Fix: ${t.title.replace(/^Problem: /, "")}`,
      description: `Permanent fix for ${ticketNumber(t)}.`,
      category: t.category,
      assignmentGroup: t.assignmentGroup,
      priority: t.priority,
      requesterId: user.id,
      assigneeId: user.id,
      status: "draft",
      risk: "medium",
      problemId: t.id,
      slaDueAt: slaDue("change", t.priority),
    })
    .returning();
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "change.create", targetType: "ticket", targetId: c.id, details: { fromProblem: t.id } });
  redirect(`/desk/${c.id}`);
}

export async function submitChangeForApproval(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user) || t.type !== "change") throw new Error("Not allowed");
  if (!t.rollbackPlan?.trim()) throw new Error("Add a rollback plan before submitting.");
  await db.update(tickets).set({ status: "awaiting_approval", updatedAt: new Date() }).where(eq(tickets.id, t.id));
  await db.insert(approvals).values({ kind: "change", targetId: t.id, title: t.title, requestedBy: user.id, approverRole: "admin" });
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "change.submit", targetType: "ticket", targetId: t.id, severity: "low" });
  revalidatePath(`/desk/${t.id}`);
}

export async function updateChangePlan(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user) || t.type !== "change") throw new Error("Not allowed");
  await db
    .update(tickets)
    .set({
      risk: str(form, "risk", 20) || t.risk,
      rollbackPlan: str(form, "rollback"),
      plannedStart: str(form, "start") ? new Date(str(form, "start")) : t.plannedStart,
      plannedEnd: str(form, "end") ? new Date(str(form, "end")) : t.plannedEnd,
      updatedAt: new Date(),
    })
    .where(eq(tickets.id, t.id));
  revalidatePath(`/desk/${t.id}`);
}

export async function rerunTriage(form: FormData) {
  const id = Number(form.get("ticketId"));
  const { user, db, t } = await loadForUser(id);
  if (!isStaff(user)) throw new Error("Not allowed");
  try {
    await triageTicket(db, t.id);
  } catch (err) {
    console.error(err);
  }
  revalidatePath(`/desk/${t.id}`);
}

export async function getCopilotSuggestion(ticketId: number): Promise<{ ok: true; data: CopilotSuggestion } | { ok: false; error: string }> {
  const { user, db, t } = await loadForUser(ticketId);
  if (!isStaff(user)) return { ok: false, error: "Not allowed" };
  try {
    const data = await suggestForTicket(db, t.id, user.id, user.email);
    return data ? { ok: true, data } : { ok: false, error: "Copilot had no suggestion." };
  } catch (err) {
    return { ok: false, error: aiErrorMessage(err) };
  }
}

export async function runWorkflowOnTicket(ticketId: number, workflowId: number, given: Record<string, string>): Promise<RunResult | { error: string }> {
  const { user, db, t } = await loadForUser(ticketId);
  if (!isStaff(user)) return { error: "Not allowed" };
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, workflowId));
  if (!wf || wf.status !== "published") return { error: "Only published workflows can run." };
  const inputs: Record<string, string> = {};
  for (const i of wf.inputs) inputs[i.name] = String(given[i.name] ?? "").slice(0, 500);
  const res = await runWorkflow(db, wf, { requesterId: t.requesterId, actorId: user.id, actorLabel: user.email, inputs, ticketId: t.id, sandbox: false });
  revalidatePath(`/desk/${t.id}`);
  return res;
}
