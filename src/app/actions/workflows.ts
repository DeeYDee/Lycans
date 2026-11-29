"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, workflows, type RunLogEntry } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { aiErrorMessage } from "@/lib/ai/client";
import { compileWorkflow } from "@/lib/ai/compiler";
import { generateTypeScript } from "@/lib/workflows/codegen";
import { runWorkflow, validateWorkflow } from "@/lib/workflows/engine";

export type CompileState = { error?: string } | undefined;

export async function createFromEnglish(_: CompileState, form: FormData): Promise<CompileState> {
  const user = await requireUser(["agent", "admin"]);
  const description = String(form.get("description") ?? "").trim();
  if (description.length < 20) return { error: "Describe the procedure in a sentence or two (at least 20 characters)." };
  const db = await getDb();
  let id: number;
  try {
    const c = await compileWorkflow(description);
    if (!c) return { error: "The Workflow Builder couldn't compile that. Try rewording it." };
    const code = generateTypeScript({ ...c, version: 1 });
    const [wf] = await db
      .insert(workflows)
      .values({
        name: c.name,
        description,
        summary: c.summary + (c.questions.length ? `\n\nOpen questions:\n- ${c.questions.join("\n- ")}` : ""),
        category: c.category,
        inputs: c.inputs,
        steps: c.steps,
        code,
        requiresApproval: c.requiresApproval,
        employeeVisible: c.employeeVisible,
        createdBy: user.id,
      })
      .returning();
    id = wf.id;
    await audit(db, { actorId: user.id, actorType: "ai", actorLabel: `Workflow Builder for ${user.email}`, action: "workflow.compile", targetType: "workflow", targetId: wf.id, details: { model: c.model, steps: c.steps.length } });
  } catch (err) {
    return { error: aiErrorMessage(err) };
  }
  redirect(`/workflows/${id}`);
}

export async function recompile(_: CompileState, form: FormData): Promise<CompileState> {
  const user = await requireUser(["agent", "admin"]);
  const id = Number(form.get("id"));
  const description = String(form.get("description") ?? "").trim();
  const db = await getDb();
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!wf) return { error: "Not found" };
  if (wf.status === "in_review") return { error: "This workflow is in review. Wait for the decision before editing." };
  try {
    const c = await compileWorkflow(description);
    if (!c) return { error: "The Workflow Builder couldn't compile that." };
    const version = wf.status === "published" || wf.status === "deprecated" ? wf.version + 1 : wf.version;
    await db
      .update(workflows)
      .set({
        description,
        summary: c.summary + (c.questions.length ? `\n\nOpen questions:\n- ${c.questions.join("\n- ")}` : ""),
        inputs: c.inputs,
        steps: c.steps,
        code: generateTypeScript({ ...c, name: wf.name, version }),
        requiresApproval: c.requiresApproval,
        version,
        status: "draft",
        lastTestOk: false,
        updatedAt: new Date(),
      })
      .where(eq(workflows.id, id));
    await audit(db, { actorId: user.id, actorType: "ai", actorLabel: `Workflow Builder for ${user.email}`, action: "workflow.recompile", targetType: "workflow", targetId: id, details: { model: c.model, version } });
  } catch (err) {
    return { error: aiErrorMessage(err) };
  }
  revalidatePath(`/workflows/${id}`);
  return undefined;
}

export async function sandboxTest(id: number, inputs: Record<string, string>): Promise<{ ok: boolean; log: RunLogEntry[]; problems: string[] }> {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!wf) return { ok: false, log: [], problems: ["Not found"] };
  const problems = validateWorkflow(wf);
  if (problems.length) return { ok: false, log: [], problems };
  const r = await runWorkflow(db, wf, { requesterId: user.id, actorId: user.id, actorLabel: user.email, inputs, sandbox: true });
  const ok = r.status !== "failed";
  await db.update(workflows).set({ lastTestOk: ok }).where(eq(workflows.id, id));
  revalidatePath(`/workflows/${id}`);
  return { ok, log: r.log, problems: [] };
}

export async function submitForReview(form: FormData) {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const id = Number(form.get("id"));
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!wf || wf.status !== "draft") throw new Error("Only drafts can be submitted.");
  const problems = validateWorkflow(wf);
  if (problems.length || !wf.lastTestOk) throw new Error("Fix the checks and pass a sandbox test first.");
  await db.update(workflows).set({ status: "in_review", updatedAt: new Date() }).where(eq(workflows.id, id));
  await db.insert(approvals).values({ kind: "workflow_publish", targetId: id, title: `Publish ${wf.name} v${wf.version}`, requestedBy: user.id, approverRole: "admin" });
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: "workflow.submit", targetType: "workflow", targetId: id, severity: "low" });
  revalidatePath(`/workflows/${id}`);
}

export async function setDeprecated(form: FormData) {
  const user = await requireUser(["admin"]);
  const db = await getDb();
  const id = Number(form.get("id"));
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id));
  if (!wf || (wf.status !== "published" && wf.status !== "deprecated")) throw new Error("Only published workflows can be deprecated or restored.");
  const next = wf.status === "deprecated" ? "published" : "deprecated";
  if (next === "published" && !wf.publishedCode) throw new Error("This workflow was never published.");
  await db.update(workflows).set({ status: next, updatedAt: new Date() }).where(eq(workflows.id, id));
  // Cancel any open publish review
  await db.update(approvals).set({ status: "rejected", decidedBy: user.id, decidedAt: new Date(), comment: "Superseded" }).where(and(eq(approvals.kind, "workflow_publish"), eq(approvals.targetId, id), eq(approvals.status, "pending")));
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: `workflow.${next === "deprecated" ? "deprecate" : "restore"}`, targetType: "workflow", targetId: id, severity: "low" });
  revalidatePath(`/workflows/${id}`);
}
