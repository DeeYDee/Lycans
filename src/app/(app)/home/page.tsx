import Link from "next/link";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, signals, tickets, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { OPEN_STATUSES, slaState, ticketNumber, timeAgo } from "@/lib/itsm";
import { PageHeader, PriorityBadge, AiBadge } from "@/components/ui";
import { ApprovalButtons } from "@/components/ApprovalButtons";
import { aiEnabled } from "@/lib/ai/client";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 86400_000);
  const all = await db.select().from(tickets).where(gt(tickets.createdAt, since));
  const open = await db.select().from(tickets).where(inArray(tickets.status, OPEN_STATUSES));
  const resolved = all.filter((t) => t.resolvedAt && (t.type === "incident" || t.type === "request"));
  const aiResolved = resolved.filter((t) => t.resolvedByAi).length;
  const aiRate = resolved.length ? Math.round((aiResolved / resolved.length) * 100) : 0;
  const atRisk = open.filter((t) => ["at_risk", "breached"].includes(slaState(t).state));
  const activeSignals = await db.select().from(signals).where(eq(signals.status, "new")).orderBy(desc(signals.createdAt));
  const roles = user.role === "admin" ? (["agent", "admin"] as const) : (["agent"] as const);
  const pending = await db
    .select({ a: approvals, who: users.name })
    .from(approvals)
    .leftJoin(users, eq(users.id, approvals.requestedBy))
    .where(and(eq(approvals.status, "pending"), inArray(approvals.approverRole, [...roles])))
    .orderBy(desc(approvals.createdAt));
  const mine = open.filter((t) => t.assigneeId === user.id).slice(0, 5);

  // 14-day AI vs human resolution trend
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (13 - i));
    return d;
  });
  const trend = days.map((d) => {
    const next = d.getTime() + 86400_000;
    const inDay = resolved.filter((t) => t.resolvedAt!.getTime() >= d.getTime() && t.resolvedAt!.getTime() < next);
    return { d, ai: inDay.filter((t) => t.resolvedByAi).length, human: inDay.filter((t) => !t.resolvedByAi).length };
  });
  const max = Math.max(1, ...trend.map((t) => t.ai + t.human));
  const channels = ["assistant", "web", "email", "workflow"].map((c) => ({ c, n: all.filter((t) => t.channel === c).length }));
  const totalCh = Math.max(1, channels.reduce((s, c) => s + c.n, 0));

  const kpis = [
    { label: "Autonomous resolution", value: `${aiRate}%`, hint: `${aiResolved} of ${resolved.length} in 30 days`, href: "/desk?view=resolved" },
    { label: "Open tickets", value: open.length, hint: `${open.filter((t) => t.status === "new").length} new`, href: "/desk?view=open" },
    { label: "SLA at risk", value: atRisk.length, hint: "amber or breached", href: "/desk?view=open" },
    { label: "Active signals", value: activeSignals.length, hint: "from background agent", href: "/signals" },
    { label: "Pending approvals", value: pending.length, hint: "waiting on you", href: "#needs-you" },
  ];

  return (
    <main className="page">
      <PageHeader title={`Good to see you, ${user.name.split(" ")[0]}`} subtitle="Service health, AI performance and what needs you." />
      {!aiEnabled() && (
        <div className="alert alert-warn">
          AI agents are off. Add your Anthropic API key to switch on the Assistant, Triage, Copilot, Workflow Builder and Signals agents.
        </div>
      )}
      <section className="kpis">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="kpi">
            <span className="label">{k.label}</span>
            <span className="value">{k.value}</span>
            <span className="xs faint">{k.hint}</span>
          </Link>
        ))}
      </section>

      <section className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Resolutions, last 14 days</h3>
            <div className="legend">
              <span>
                <span className="swatch" style={{ background: "var(--accent)" }} />
                AI-resolved
              </span>
              <span>
                <span className="swatch" style={{ background: "var(--border-strong)" }} />
                Human-resolved
              </span>
            </div>
          </div>
          <div className="bars" role="img" aria-label="Bar chart of AI and human resolutions per day">
            {trend.map((t) => (
              <div key={t.d.toISOString()} className="bar-col" title={`${t.d.toLocaleDateString("en-GB")}: ${t.ai} AI, ${t.human} human`}>
                <div className="bar-human" style={{ height: `${(t.human / max) * 100}%` }} />
                <div className="bar-ai" style={{ height: `${(t.ai / max) * 100}%` }} />
              </div>
            ))}
          </div>
          <table className="sr-only">
            <tbody>
              {trend.map((t) => (
                <tr key={t.d.toISOString()}>
                  <td>{t.d.toDateString()}</td>
                  <td>{t.ai} AI</td>
                  <td>{t.human} human</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <div className="card-header">
            <h3>Where requests come from</h3>
            <span className="xs faint">30 days</span>
          </div>
          <div className="stack">
            {channels.map((c) => (
              <div key={c.c} className="stack" style={{ gap: 4 }}>
                <div className="row-between small">
                  <span style={{ textTransform: "capitalize" }}>{c.c === "assistant" ? "Assistant (chat)" : c.c}</span>
                  <span className="muted">{c.n}</span>
                </div>
                <div style={{ height: 6, background: "var(--surface-2)", borderRadius: 99 }}>
                  <div style={{ width: `${(c.n / totalCh) * 100}%`, height: "100%", background: c.c === "assistant" ? "var(--accent)" : "var(--border-strong)", borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid-2" id="needs-you">
        <div className="card">
          <div className="card-header">
            <h3>Needs you</h3>
            <span className="badge">{pending.length + activeSignals.length + mine.length}</span>
          </div>
          <div className="list">
            {pending.map(({ a, who }) => (
              <div key={a.id} className="list-item">
                <div>
                  <div className="small">
                    <span className="badge badge-amber" style={{ marginRight: 8 }}>
                      {a.kind === "change" ? "CAB" : a.kind === "workflow_publish" ? "Publish" : "Request"}
                    </span>
                    {a.kind === "change" ? (
                      <Link className="link" href={`/desk/${a.targetId}`}>
                        {a.title}
                      </Link>
                    ) : a.kind === "workflow_publish" ? (
                      <Link className="link" href={`/workflows/${a.targetId}`}>
                        {a.title}
                      </Link>
                    ) : (
                      a.title
                    )}
                  </div>
                  <div className="xs faint">
                    from {who ?? "someone"} · {timeAgo(a.createdAt)}
                  </div>
                </div>
                <ApprovalButtons approvalId={a.id} />
              </div>
            ))}
            {activeSignals.slice(0, 3).map((s) => (
              <Link key={s.id} href={`/signals?id=${s.id}`} className="list-item">
                <div>
                  <div className="small">
                    <span className="badge badge-red" style={{ marginRight: 8 }}>
                      Signal
                    </span>
                    {s.title}
                  </div>
                  <div className="xs faint">
                    {s.ticketIds.length} related tickets · {s.confidence}% confidence
                  </div>
                </div>
                <AiBadge label="Background agent" />
              </Link>
            ))}
            {mine.map((t) => (
              <Link key={t.id} href={`/desk/${t.id}`} className="list-item">
                <div className="small">
                  <span className="mono faint">{ticketNumber(t)}</span> {t.title}
                </div>
                <PriorityBadge priority={t.priority} />
              </Link>
            ))}
            {pending.length + activeSignals.length + mine.length === 0 && <p className="small faint">You're all caught up.</p>}
          </div>
        </div>
        <div className="card">
          <div className="card-header">
            <h3>SLA watch</h3>
            <Link className="small link" href="/desk">
              Open queue
            </Link>
          </div>
          <div className="list">
            {atRisk.slice(0, 6).map((t) => (
              <Link key={t.id} href={`/desk/${t.id}`} className="list-item">
                <div className="small">
                  <span className="mono faint">{ticketNumber(t)}</span> {t.title}
                </div>
                <span className={`badge ${slaState(t).state === "breached" ? "badge-red" : "badge-amber"}`}>{slaState(t).state === "breached" ? "Breached" : "At risk"}</span>
              </Link>
            ))}
            {atRisk.length === 0 && <p className="small faint">No SLAs at risk.</p>}
          </div>
        </div>
      </section>
    </main>
  );
}
