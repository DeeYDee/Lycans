import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, assets, conversations, ticketComments, tickets, users, workflows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/client";
import { ASSIGNMENT_GROUPS, OPEN_STATUSES, PRIORITIES, PRIORITY_LABEL, STATUSES, TYPE_LABEL, statusLabel, ticketNumber, timeAgo } from "@/lib/itsm";
import {
  addComment,
  linkToProblem,
  raiseChangeFromProblem,
  rerunTriage,
  submitChangeForApproval,
  updateChangePlan,
  updateTicket,
} from "@/app/actions/tickets";
import { AiBadge, PriorityBadge, SlaBadge, StatusBadge, TypeBadge } from "@/components/ui";
import { Copilot } from "@/components/Copilot";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(["agent", "admin"]);
  const { id } = await params;
  const db = await getDb();
  const [t] = await db.select().from(tickets).where(eq(tickets.id, Number(id)));
  if (!t) notFound();

  const [requester] = await db.select().from(users).where(eq(users.id, t.requesterId));
  const staff = await db.select().from(users).where(inArray(users.role, ["agent", "admin"]));
  const comments = await db.select().from(ticketComments).where(eq(ticketComments.ticketId, t.id)).orderBy(asc(ticketComments.createdAt));
  const owned = await db.select().from(assets).where(eq(assets.ownerId, t.requesterId));
  const otherOpen = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.requesterId, t.requesterId), ne(tickets.id, t.id), inArray(tickets.status, OPEN_STATUSES)))
    .limit(5);
  const linked = await db.select().from(tickets).where(eq(tickets.problemId, t.id));
  const parent = t.problemId ? (await db.select().from(tickets).where(eq(tickets.id, t.problemId)))[0] : null;
  const problems = await db.select().from(tickets).where(and(eq(tickets.type, "problem"), inArray(tickets.status, OPEN_STATUSES))).limit(20);
  const appr = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.kind, "change"), eq(approvals.targetId, t.id)))
    .orderBy(desc(approvals.createdAt));
  const published = await db.select().from(workflows).where(eq(workflows.status, "published"));
  const [convo] = await db.select().from(conversations).where(eq(conversations.ticketId, t.id)).limit(1);
  const triage = t.aiTriage;
  const fmt = (d: Date | null) => (d ? d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "Not set");

  return (
    <main className="page">
      <div className="stack" style={{ gap: 8 }}>
        <div className="row small muted">
          <Link href="/desk" className="link">
            Service Desk
          </Link>
          <span>/</span>
          <span className="mono">{ticketNumber(t)}</span>
        </div>
        <div className="row-between">
          <h1 style={{ fontSize: 24 }}>{t.title}</h1>
        </div>
        <div className="row">
          <TypeBadge type={t.type} />
          <StatusBadge status={t.status} />
          <PriorityBadge priority={t.priority} />
          <SlaBadge {...t} />
          <span className="badge">{t.assignmentGroup}</span>
          <span className="badge">via {t.channel}</span>
          {t.resolvedByAi && <AiBadge label="Resolved by Assistant" />}
        </div>
      </div>

      {t.status === "awaiting_approval" && (
        <div className="alert alert-warn">Awaiting approval. {appr[0] ? `Approver: ${appr[0].approverRole}. Status: ${appr[0].status}.` : "See Home for the approval."}</div>
      )}

      <div className="split">
        <div className="stack-lg">
          <section className="card">
            <div className="card-header">
              <h3>Description</h3>
              <span className="xs faint">
                Opened {timeAgo(t.createdAt)} by {requester?.name}
              </span>
            </div>
            <p className="prose">{t.description || <span className="faint">No description.</span>}</p>
          </section>

          {triage && (
            <section className="card card-ai">
              <div className="card-header">
                <h3>Triage</h3>
                <AiBadge />
              </div>
              <p>{triage.summary}</p>
              <p className="small muted" style={{ marginTop: 8 }}>
                Suggested {triage.priority.toUpperCase()}, {triage.category}, {triage.assignmentGroup}. Confidence {triage.confidence}%. {triage.rationale}
              </p>
              <p className="xs faint" style={{ marginTop: 8 }}>
                Model {triage.model} · {new Date(triage.at).toLocaleString("en-GB")}
              </p>
            </section>
          )}
          {!triage && (t.type === "incident" || t.type === "request") && (
            <form action={rerunTriage}>
              <input type="hidden" name="ticketId" value={t.id} />
              <button className="btn btn-sm" disabled={!aiEnabled()}>
                Run triage agent
              </button>
            </form>
          )}

          {t.type === "change" && (
            <section className="card">
              <div className="card-header">
                <h3>Change plan and CAB approval</h3>
                <span className={`badge ${t.risk === "high" ? "badge-red" : t.risk === "medium" ? "badge-amber" : ""}`}>Risk: {t.risk ?? "n/a"}</span>
              </div>
              <form action={updateChangePlan} className="stack">
                <input type="hidden" name="ticketId" value={t.id} />
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="risk">Risk</label>
                    <select className="select" id="risk" name="risk" defaultValue={t.risk ?? "medium"}>
                      <option>low</option>
                      <option>medium</option>
                      <option>high</option>
                    </select>
                  </div>
                  <div className="field">
                    <span className="label">Window</span>
                    <span className="small">
                      {fmt(t.plannedStart)} to {fmt(t.plannedEnd)}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor="start">Planned start</label>
                    <input className="input" type="datetime-local" id="start" name="start" />
                  </div>
                  <div className="field">
                    <label htmlFor="end">Planned end</label>
                    <input className="input" type="datetime-local" id="end" name="end" />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="rollback">Rollback plan</label>
                  <textarea className="textarea" id="rollback" name="rollback" defaultValue={t.rollbackPlan ?? ""} />
                </div>
                <div className="row">
                  <button className="btn">Save plan</button>
                </div>
              </form>
              <hr className="divider" />
              <div className="stack">
                {appr.map((a) => (
                  <div key={a.id} className="row-between small">
                    <span>
                      CAB approval by {a.approverRole} · requested {timeAgo(a.createdAt)}
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
                {t.status === "draft" && (
                  <form action={submitChangeForApproval}>
                    <input type="hidden" name="ticketId" value={t.id} />
                    <button className="btn btn-primary">Submit for CAB approval</button>
                  </form>
                )}
              </div>
            </section>
          )}

          {(t.type === "problem" || linked.length > 0) && (
            <section className="card">
              <div className="card-header">
                <h3>Linked records</h3>
                {t.type === "problem" && (
                  <form action={raiseChangeFromProblem}>
                    <input type="hidden" name="ticketId" value={t.id} />
                    <button className="btn btn-sm">Raise a change</button>
                  </form>
                )}
              </div>
              <div className="list">
                {linked.map((l) => (
                  <Link key={l.id} href={`/desk/${l.id}`} className="list-item">
                    <span>
                      <span className="mono small">{ticketNumber(l)}</span> {l.title}
                    </span>
                    <StatusBadge status={l.status} />
                  </Link>
                ))}
                {linked.length === 0 && <span className="small faint">No linked records yet.</span>}
              </div>
            </section>
          )}

          {convo && (
            <section className="card">
              <div className="card-header">
                <h3>Assistant transcript</h3>
                <span className="xs faint">Before hand-off</span>
              </div>
              <div className="chat">
                {convo.transcript.map((m, i) => (
                  <div key={i} className={`bubble ${m.role}`}>
                    {m.text}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="stack">
            <h3>Activity</h3>
            <div className="timeline">
              {comments.map((c) => (
                <div key={c.id} className={`entry ${c.internal ? "internal" : ""} ${c.isAi ? "ai" : ""}`}>
                  <div className="meta">
                    <strong style={{ color: "var(--text)" }}>{c.authorLabel || "System"}</strong>
                    {c.internal && <span className="badge badge-amber">Internal</span>}
                    {c.isAi && <AiBadge />}
                    <span>{timeAgo(c.createdAt)}</span>
                  </div>
                  <div className="body">{c.body}</div>
                </div>
              ))}
              {comments.length === 0 && <p className="small faint">No activity yet.</p>}
            </div>
            <form action={addComment} className="card stack">
              <input type="hidden" name="ticketId" value={t.id} />
              <label className="label" htmlFor="body">
                Reply
              </label>
              <textarea className="textarea" id="body" name="body" required placeholder="Write to the requester, or tick internal note." />
              <div className="row-between">
                <label className="checkbox">
                  <input type="checkbox" name="internal" /> Internal note (requester can't see it)
                </label>
                <button className="btn btn-primary">Send</button>
              </div>
            </form>
          </section>
        </div>

        <aside className="stack-lg">
          <form key={t.updatedAt.getTime()} action={updateTicket} className="card stack">
            <input type="hidden" name="ticketId" value={t.id} />
            <h3 style={{ fontSize: 14 }}>Properties</h3>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select className="select" id="status" name="status" defaultValue={t.status}>
                {STATUSES[t.type].map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="priority">Priority</label>
              <select className="select" id="priority" name="priority" defaultValue={t.priority}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="group">Assignment group</label>
              <select className="select" id="group" name="group" defaultValue={t.assignmentGroup}>
                {ASSIGNMENT_GROUPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="assigneeId">Assignee</label>
              <select className="select" id="assigneeId" name="assigneeId" defaultValue={t.assigneeId ? String(t.assigneeId) : "none"}>
                <option value="none">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn">Save</button>
          </form>

          <Copilot
            ticketId={t.id}
            aiOn={aiEnabled()}
            workflows={published.map((w) => ({ id: w.id, name: w.name, summary: w.summary, inputs: w.inputs, requiresApproval: w.requiresApproval, steps: w.steps.map((s) => ({ title: s.title })) }))}
          />

          <section className="card stack">
            <div className="row-between">
              <h3 style={{ fontSize: 14 }}>Context</h3>
              <span className="xs faint">Context Graph</span>
            </div>
            <div>
              <div>{requester?.name}</div>
              <div className="small muted">
                {requester?.title} · {requester?.department}
              </div>
              <div className="small faint">{requester?.email}</div>
            </div>
            <div className="list">
              {owned.map((a) => (
                <div key={a.id} className="list-item small">
                  <span>
                    <span className="faint" style={{ textTransform: "capitalize" }}>
                      {a.kind}
                    </span>{" "}
                    {a.name}
                  </span>
                  <span className="xs faint" title={`Source: ${a.source}`}>
                    {a.status === "active" ? timeAgo(a.lastSeenAt) : a.status} · {a.source}
                  </span>
                </div>
              ))}
              {owned.length === 0 && <span className="small faint">No devices or apps on record.</span>}
            </div>
            {otherOpen.length > 0 && (
              <>
                <span className="label">Other open tickets</span>
                {otherOpen.map((o) => (
                  <Link key={o.id} href={`/desk/${o.id}`} className="small link">
                    {ticketNumber(o)} {o.title}
                  </Link>
                ))}
              </>
            )}
          </section>

          {t.type !== "problem" && t.type !== "change" && (
            <form action={linkToProblem} className="card stack">
              <input type="hidden" name="ticketId" value={t.id} />
              <h3 style={{ fontSize: 14 }}>Problem</h3>
              {parent ? (
                <Link className="small link" href={`/desk/${parent.id}`}>
                  Linked to {ticketNumber(parent)} {parent.title}
                </Link>
              ) : (
                <>
                  <select className="select" name="problemId" defaultValue="">
                    <option value="">Create a new problem from this ticket</option>
                    {problems.map((p) => (
                      <option key={p.id} value={p.id}>
                        {ticketNumber(p)} {p.title}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-sm">Link</button>
                </>
              )}
            </form>
          )}
          <p className="xs faint">{TYPE_LABEL[t.type]} · updated {timeAgo(t.updatedAt)}</p>
        </aside>
      </div>
    </main>
  );
}
