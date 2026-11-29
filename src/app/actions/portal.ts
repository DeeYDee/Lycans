"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { conversations, workflows, type ChatEntry, type PendingAction } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { aiErrorMessage } from "@/lib/ai/client";
import { askAssistant } from "@/lib/ai/assistant";
import { runWorkflow } from "@/lib/workflows/engine";
import { ticketNumber } from "@/lib/itsm";
import { tickets } from "@/db/schema";

export type ChatView = { conversationId: number | null; transcript: ChatEntry[]; actions: PendingAction[]; error?: string };

async function view(conversationId: number, userId: number): Promise<ChatView> {
  const db = await getDb();
  const [c] = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)));
  if (!c) return { conversationId: null, transcript: [], actions: [] };
  return { conversationId: c.id, transcript: c.transcript, actions: c.actions };
}

export async function sendToAssistant(conversationId: number | null, message: string): Promise<ChatView> {
  const user = await requireUser();
  const db = await getDb();
  if (!message.trim()) return conversationId ? view(conversationId, user.id) : { conversationId: null, transcript: [], actions: [] };
  try {
    const id = await askAssistant(db, user, conversationId ?? undefined, message);
    return view(id, user.id);
  } catch (err) {
    console.error(err);
    const base = conversationId ? await view(conversationId, user.id) : { conversationId: null, transcript: [], actions: [] };
    return { ...base, error: aiErrorMessage(err) };
  }
}

export async function decideAction(conversationId: number, actionId: string, confirm: boolean): Promise<ChatView> {
  const user = await requireUser();
  const db = await getDb();
  const [c] = await db.select().from(conversations).where(and(eq(conversations.id, conversationId), eq(conversations.userId, user.id)));
  if (!c) return { conversationId: null, transcript: [], actions: [] };
  const action = c.actions.find((a) => a.id === actionId);
  if (!action || action.status !== "proposed") return view(c.id, user.id);

  let text = "Okay, I've cancelled that.";
  if (confirm) {
    const [wf] = await db.select().from(workflows).where(eq(workflows.id, action.workflowId));
    if (!wf || wf.status !== "published" || !wf.employeeVisible) {
      text = "That workflow is no longer available, so nothing was changed. I can open a ticket instead.";
    } else {
      const r = await runWorkflow(db, wf, { requesterId: user.id, actorId: user.id, actorLabel: user.email, inputs: action.inputs, sandbox: false });
      const [t] = r.ticketId ? await db.select().from(tickets).where(eq(tickets.id, r.ticketId)) : [];
      const num = t ? ticketNumber(t) : "";
      action.runId = r.runId ?? undefined;
      if (r.status === "failed") text = `Something went wrong running "${wf.name}". ${r.log.at(-1)?.message ?? ""} I've logged it${num ? ` on ${num}` : ""} and a person will follow up.`;
      else if (r.status === "awaiting_approval") text = `Done. I've submitted "${wf.name}"${num ? ` as ${num}` : ""}. It needs approval first, and I'll update you there.`;
      else text = `Done. "${wf.name}" ran successfully${num ? ` (${num})` : ""}.\n${r.log.map((l) => `• ${l.message}`).join("\n")}`;
      if (t) c.ticketId = t.id;
    }
  }
  action.status = confirm ? "confirmed" : "cancelled";
  const transcript: ChatEntry[] = [...c.transcript, { role: "assistant", text, at: new Date().toISOString() }];
  const history = [...(c.history as { role: string; content: string }[]), { role: "user", content: confirm ? `[I pressed Confirm on "${action.workflowName}"]` : `[I cancelled "${action.workflowName}"]` }, { role: "assistant", content: text }];
  await db.update(conversations).set({ actions: c.actions, transcript, history, ticketId: c.ticketId, updatedAt: new Date() }).where(eq(conversations.id, c.id));
  await audit(db, {
    actorId: user.id,
    actorType: "user",
    actorLabel: user.email,
    action: confirm ? "assistant.action_confirmed" : "assistant.action_cancelled",
    targetType: "workflow",
    targetId: action.workflowId,
    severity: "low",
    details: { conversationId: c.id, runId: action.runId ?? null },
  });
  revalidatePath("/portal");
  return view(c.id, user.id);
}

export async function rateConversation(conversationId: number, rating: "up" | "down") {
  const user = await requireUser();
  const db = await getDb();
  await db.update(conversations).set({ feedback: rating }).where(and(eq(conversations.id, conversationId), eq(conversations.userId, user.id)));
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "assistant.feedback", targetType: "conversation", targetId: conversationId, details: { rating } });
}

export async function requestCatalogItem(form: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(form.get("workflowId"));
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!wf || wf.status !== "published" || !wf.employeeVisible) throw new Error("This request type isn't available.");
  const inputs: Record<string, string> = {};
  for (const i of wf.inputs) inputs[i.name] = String(form.get(i.name) ?? "").slice(0, 500);
  const r = await runWorkflow(db, wf, { requesterId: user.id, actorId: user.id, actorLabel: user.email, inputs, sandbox: false });
  if (r.ticketId) redirect(`/portal/requests/${r.ticketId}`);
  redirect("/portal");
}
