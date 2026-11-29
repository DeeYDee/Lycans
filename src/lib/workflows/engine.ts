import "server-only";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import {
  approvals,
  assets,
  ticketComments,
  tickets,
  users,
  workflowRuns,
  workflows,
  type Priority,
  type RunLogEntry,
  type TicketType,
} from "@/db/schema";
import { audit } from "@/lib/audit";
import { PRIORITIES, STATUSES, TICKET_TYPES, slaDue, ticketNumber } from "@/lib/itsm";
import { actionSpec } from "./actions";

type Workflow = typeof workflows.$inferSelect;

export type RunContext = {
  requesterId: number;
  actorId: number;
  actorLabel: string;
  inputs: Record<string, string>;
  ticketId?: number | null;
  sandbox: boolean;
};

export type RunResult = {
  runId: number | null;
  status: "succeeded" | "failed" | "awaiting_approval";
  log: RunLogEntry[];
  ticketId: number | null;
};

function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

/** Validate a workflow definition before it can be tested or published. */
export function validateWorkflow(wf: Pick<Workflow, "steps" | "inputs">): string[] {
  const problems: string[] = [];
  if (wf.steps.length === 0) problems.push("The workflow has no steps.");
  const inputNames = new Set(wf.inputs.map((i) => i.name));
  wf.steps.forEach((s, i) => {
    const spec = actionSpec(s.action);
    if (!spec) {
      problems.push(`Step ${i + 1} uses unknown action "${s.action}".`);
      return;
    }
    for (const p of spec.params) {
      if (p.required && !s.params[p.name]) problems.push(`Step ${i + 1} (${s.title}) is missing "${p.name}".`);
    }
    for (const v of JSON.stringify(s.params).matchAll(/\{\{\s*input\.(\w+)\s*\}\}/g)) {
      if (!inputNames.has(v[1])) problems.push(`Step ${i + 1} references undefined input "${v[1]}".`);
    }
  });
  return problems;
}

/**
 * Run a workflow deterministically. In sandbox mode nothing is written:
 * each step reports what it would do.
 */
export async function runWorkflow(db: DB, wf: Workflow, ctx: RunContext, startAt = 0, existingRunId?: number): Promise<RunResult> {
  const [requester] = await db.select().from(users).where(eq(users.id, ctx.requesterId));
  if (!requester) throw new Error("Requester not found");

  for (const input of wf.inputs) {
    if (input.required && !ctx.inputs[input.name]?.trim()) {
      return { runId: null, status: "failed", log: [{ stepId: "-", title: "Inputs", ok: false, message: `Missing input: ${input.label}` }], ticketId: null };
    }
  }

  const log: RunLogEntry[] = [];
  let ticketId = ctx.ticketId ?? null;
  let status: RunResult["status"] = "succeeded";
  let resumeAt: number | null = null;

  const vars = (): Record<string, string> => {
    const v: Record<string, string> = {
      "requester.name": requester.name,
      "requester.email": requester.email,
      "requester.department": requester.department,
      "workflow.name": wf.name,
    };
    for (const [k, val] of Object.entries(ctx.inputs)) v[`input.${k}`] = val;
    if (ticketId) v["ticket.id"] = String(ticketId);
    return v;
  };

  const needTicket = async (): Promise<number> => {
    if (ticketId) return ticketId;
    if (ctx.sandbox) return -1;
    const [t] = await db
      .insert(tickets)
      .values({
        type: "request",
        title: `${wf.name} for ${requester.name}`,
        description: `Created by workflow "${wf.name}" v${wf.version}.`,
        requesterId: requester.id,
        channel: "workflow",
        priority: "p3",
        slaDueAt: slaDue("request", "p3"),
      })
      .returning();
    ticketId = t.id;
    return t.id;
  };

  const comment = async (body: string, internal = false) => {
    const id = await needTicket();
    if (ctx.sandbox) return;
    await db.insert(ticketComments).values({
      ticketId: id,
      body,
      internal,
      isAi: false,
      authorLabel: `Workflow: ${wf.name}`,
    });
  };

  for (let i = startAt; i < wf.steps.length; i++) {
    const step = wf.steps[i];
    const p: Record<string, string> = {};
    for (const [k, v] of Object.entries(step.params)) p[k] = render(String(v), vars());
    const ok = (message: string) => log.push({ stepId: step.id, title: step.title, ok: true, message: (ctx.sandbox ? "[sandbox] " : "") + message });
    try {
      switch (step.action) {
        case "create_ticket": {
          const type = (TICKET_TYPES.includes(p.type as TicketType) ? p.type : "request") as TicketType;
          const priority = (PRIORITIES.includes(p.priority as Priority) ? p.priority : "p3") as Priority;
          if (ctx.sandbox) {
            ok(`Would create a ${type} "${p.title}" (${priority}) for ${requester.name}.`);
            ticketId = ticketId ?? -1;
            break;
          }
          const [t] = await db
            .insert(tickets)
            .values({
              type,
              priority,
              title: p.title || wf.name,
              description: `Created by workflow "${wf.name}" v${wf.version}.`,
              requesterId: requester.id,
              assignmentGroup: p.assignment_group || "Service Desk",
              channel: "workflow",
              status: type === "change" ? "draft" : "new",
              slaDueAt: slaDue(type, priority),
            })
            .returning();
          if (!ticketId || ticketId < 0) ticketId = t.id;
          ok(`Created ${ticketNumber(t)} "${t.title}".`);
          break;
        }
        case "add_comment":
          await comment(p.text, p.internal === "true");
          ok(`Added ${p.internal === "true" ? "internal note" : "comment"}: "${p.text}"`);
          break;
        case "notify_requester":
          await comment(p.message);
          ok(`Notified ${requester.name}: "${p.message}"`);
          break;
        case "assign_group": {
          const id = await needTicket();
          if (!ctx.sandbox) await db.update(tickets).set({ assignmentGroup: p.group, updatedAt: new Date() }).where(eq(tickets.id, id));
          ok(`Assigned to ${p.group}.`);
          break;
        }
        case "set_priority": {
          if (!PRIORITIES.includes(p.priority as Priority)) throw new Error(`Invalid priority "${p.priority}"`);
          const id = await needTicket();
          if (!ctx.sandbox) await db.update(tickets).set({ priority: p.priority as Priority, updatedAt: new Date() }).where(eq(tickets.id, id));
          ok(`Priority set to ${p.priority.toUpperCase()}.`);
          break;
        }
        case "set_status": {
          const id = await needTicket();
          const allowed = new Set(Object.values(STATUSES).flat());
          if (!allowed.has(p.status)) throw new Error(`Invalid status "${p.status}"`);
          if (!ctx.sandbox) {
            const resolved = p.status === "resolved" || p.status === "closed";
            await db
              .update(tickets)
              .set({ status: p.status, updatedAt: new Date(), ...(resolved ? { resolvedAt: new Date() } : {}) })
              .where(eq(tickets.id, id));
          }
          ok(`Status set to ${p.status}.`);
          break;
        }
        case "grant_app_access": {
          if (!ctx.sandbox) {
            const existing = await db
              .select()
              .from(assets)
              .where(and(eq(assets.ownerId, requester.id), eq(assets.kind, "app"), eq(assets.name, p.app)));
            if (existing.length === 0) {
              await db.insert(assets).values({ ownerId: requester.id, kind: "app", name: p.app, source: "Lycans workflow", status: "active" });
            } else {
              await db.update(assets).set({ status: "active", lastSeenAt: new Date() }).where(eq(assets.id, existing[0].id));
            }
          }
          ok(`Granted ${requester.name} access to ${p.app}.`);
          break;
        }
        case "revoke_app_access": {
          if (!ctx.sandbox) {
            await db
              .update(assets)
              .set({ status: "revoked", lastSeenAt: new Date() })
              .where(and(eq(assets.ownerId, requester.id), eq(assets.kind, "app"), eq(assets.name, p.app)));
          }
          ok(`Revoked ${requester.name}'s access to ${p.app}.`);
          break;
        }
        case "request_approval": {
          const role = p.approver_role === "agent" ? "agent" : "admin";
          if (ctx.sandbox) {
            ok(`Would pause here until an ${role} approves. Later steps run after approval.`);
            break;
          }
          const id = await needTicket();
          await db.update(tickets).set({ status: "awaiting_approval", updatedAt: new Date() }).where(eq(tickets.id, id));
          ok(`Waiting for approval from an ${role}.`);
          status = "awaiting_approval";
          resumeAt = i + 1;
          break;
        }
        default:
          throw new Error(`Unknown action "${step.action}" is not allowed.`);
      }
    } catch (err) {
      log.push({ stepId: step.id, title: step.title, ok: false, message: err instanceof Error ? err.message : String(err) });
      status = "failed";
      break;
    }
    if (status === "awaiting_approval") break;
  }

  if (ticketId !== null && ticketId < 0) ticketId = null;

  let runId: number | null = existingRunId ?? null;
  if (existingRunId) {
    const [prev] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, existingRunId));
    await db
      .update(workflowRuns)
      .set({ status, log: [...(prev?.log ?? []), ...log], resumeAt, ticketId })
      .where(eq(workflowRuns.id, existingRunId));
  } else {
    const [run] = await db
      .insert(workflowRuns)
      .values({
        workflowId: wf.id,
        workflowVersion: wf.version,
        ticketId,
        triggeredBy: ctx.actorId,
        sandbox: ctx.sandbox,
        status,
        inputs: ctx.inputs,
        log,
        resumeAt,
      })
      .returning();
    runId = run.id;
  }

  if (status === "awaiting_approval" && runId) {
    const role = wf.steps[(resumeAt ?? 1) - 1]?.params.approver_role === "agent" ? "agent" : "admin";
    await db.insert(approvals).values({
      kind: "workflow_run",
      targetId: runId,
      title: `${wf.name} for ${requester.name}`,
      requestedBy: ctx.actorId,
      approverRole: role,
    });
  }

  await audit(db, {
    actorId: ctx.actorId,
    actorType: "user",
    actorLabel: ctx.actorLabel,
    action: ctx.sandbox ? "workflow.test_run" : "workflow.run",
    targetType: "workflow",
    targetId: wf.id,
    outcome: status === "failed" ? "failure" : "success",
    severity: ctx.sandbox ? "info" : "low",
    details: { runId, version: wf.version, status, ticketId, inputs: ctx.inputs },
  });

  return { runId, status, log, ticketId };
}

/** Continue a run that was paused for approval. */
export async function resumeRun(db: DB, runId: number, approverId: number, approverLabel: string): Promise<RunResult | null> {
  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, runId));
  if (!run || run.status !== "awaiting_approval") return null;
  const [wf] = await db.select().from(workflows).where(eq(workflows.id, run.workflowId));
  if (!wf) return null;
  if (run.ticketId) {
    await db.update(tickets).set({ status: "in_progress", updatedAt: new Date() }).where(eq(tickets.id, run.ticketId));
    await db.insert(ticketComments).values({ ticketId: run.ticketId, body: `Approved by ${approverLabel}.`, authorLabel: `Workflow: ${wf.name}` });
  }
  const [requesterRow] = await db.select().from(tickets).where(eq(tickets.id, run.ticketId ?? -1));
  return runWorkflow(
    db,
    wf,
    {
      requesterId: requesterRow?.requesterId ?? run.triggeredBy ?? approverId,
      actorId: approverId,
      actorLabel: approverLabel,
      inputs: run.inputs,
      ticketId: run.ticketId,
      sandbox: false,
    },
    run.resumeAt ?? 0,
    run.id,
  );
}
