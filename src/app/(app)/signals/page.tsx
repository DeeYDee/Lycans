import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { signals, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/client";
import { ticketNumber, timeAgo } from "@/lib/itsm";
import { decideSignal } from "@/app/actions/signals";
import { AiBadge, AiOffNotice, PageHeader, StatusBadge } from "@/components/ui";
import { RunSignals } from "@/components/RunSignals";

export const metadata = { title: "Signals" };

export default async function SignalsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireUser(["agent", "admin"]);
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select().from(signals).orderBy(desc(signals.createdAt)).limit(50);
  const selected = rows.find((r) => String(r.id) === sp.id) ?? rows.find((r) => r.status === "new") ?? rows[0];
  const related = selected?.ticketIds.length ? await db.select().from(tickets).where(inArray(tickets.id, selected.ticketIds)) : [];
  related.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const sevClass = (s: string) => (s === "critical" || s === "high" ? "badge-red" : s === "medium" ? "badge-amber" : "");

  return (
    <main className="page">
      <PageHeader title="Signals" subtitle="The background agent correlates incidents to catch multi-user problems early and proposes a fix for approval.">
        <RunSignals aiOn={aiEnabled()} />
      </PageHeader>
      {!aiEnabled() && <AiOffNotice />}
      <div className="split" style={{ gridTemplateColumns: "340px minmax(0,1fr)" }}>
        <div className="card card-flush">
          <div className="list" style={{ padding: "0 16px" }}>
            {rows.map((s) => (
              <Link key={s.id} href={`/signals?id=${s.id}`} className="list-item" style={selected?.id === s.id ? { boxShadow: "inset 2px 0 0 var(--accent)", paddingLeft: 8 } : {}}>
                <div>
                  <div className="small">{s.title}</div>
                  <div className="xs faint">
                    {s.ticketIds.length} tickets · {timeAgo(s.createdAt)}
                  </div>
                </div>
                <div className="stack" style={{ gap: 4, alignItems: "flex-end" }}>
                  <span className={`badge ${sevClass(s.severity)}`}>{s.severity}</span>
                  {s.status !== "new" && <StatusBadge status={s.status} />}
                </div>
              </Link>
            ))}
            {rows.length === 0 && <p className="small faint" style={{ padding: 16 }}>No signals yet. Run the background agent to analyse open incidents.</p>}
          </div>
        </div>
        {selected && (
          <div className="stack-lg">
            <section className="card card-ai">
              <div className="card-header">
                <h2 style={{ fontSize: 18 }}>{selected.title}</h2>
                <AiBadge label="Background agent" />
              </div>
              <div className="row" style={{ marginBottom: 12 }}>
                <span className={`badge ${sevClass(selected.severity)}`}>{selected.severity}</span>
                <span className="badge">{selected.confidence}% confidence</span>
                <span className="badge">{selected.ticketIds.length} affected users</span>
                <StatusBadge status={selected.status} />
              </div>
              <p>{selected.summary}</p>
            </section>
            <section className="grid-2">
              <div className="card">
                <div className="card-header">
                  <h3>Evidence timeline</h3>
                </div>
                <div className="list">
                  {related.map((t) => (
                    <Link key={t.id} href={`/desk/${t.id}`} className="list-item">
                      <div className="small">
                        <span className="mono faint">{ticketNumber(t)}</span> {t.title}
                      </div>
                      <span className="xs faint">{timeAgo(t.createdAt)}</span>
                    </Link>
                  ))}
                </div>
              </div>
              <div className="card stack">
                <h3 style={{ fontSize: 14 }}>Proposed fix</h3>
                <pre className="code" style={{ whiteSpace: "pre-wrap" }}>{selected.proposedFix}</pre>
                <span className="label">Rollback plan</span>
                <p className="small muted prose">{selected.rollbackPlan}</p>
                {selected.status === "new" ? (
                  <form action={decideSignal} className="row">
                    <input type="hidden" name="signalId" value={selected.id} />
                    <button className="btn btn-primary" name="decision" value="approve">
                      Approve and open problem
                    </button>
                    <button className="btn" name="decision" value="false_positive">
                      False positive
                    </button>
                    <button className="btn btn-ghost" name="decision" value="reject">
                      Reject
                    </button>
                  </form>
                ) : selected.problemTicketId ? (
                  <Link className="link small" href={`/desk/${selected.problemTicketId}`}>
                    Open the linked problem
                  </Link>
                ) : null}
                <p className="xs faint">Approving creates a Problem, links every affected incident and tells each requester we are on it. The fix itself is applied by your team.</p>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
