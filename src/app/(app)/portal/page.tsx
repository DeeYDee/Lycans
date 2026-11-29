import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { assets, conversations, tickets, workflows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/client";
import { ticketNumber, timeAgo } from "@/lib/itsm";
import { createTicket } from "@/app/actions/tickets";
import { requestCatalogItem } from "@/app/actions/portal";
import { Assistant } from "@/components/Assistant";
import { StatusBadge } from "@/components/ui";

export const metadata = { title: "Help" };

export default async function PortalPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const db = await getDb();
  const [convo] = sp.new
    ? []
    : await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.userId, user.id)))
        .orderBy(desc(conversations.updatedAt))
        .limit(1);
  const fresh = convo && Date.now() - convo.updatedAt.getTime() < 8 * 3600_000 ? convo : null;
  const mine = await db.select().from(tickets).where(eq(tickets.requesterId, user.id)).orderBy(desc(tickets.updatedAt)).limit(8);
  const catalog = await db.select().from(workflows).where(and(eq(workflows.status, "published"), eq(workflows.employeeVisible, true)));
  const owned = await db.select().from(assets).where(eq(assets.ownerId, user.id));

  return (
    <main className="page">
      <Assistant
        key={fresh?.id ?? "new"}
        name={user.name}
        aiOn={aiEnabled()}
        initial={fresh ? { conversationId: fresh.id, transcript: fresh.transcript, actions: fresh.actions } : { conversationId: null, transcript: [], actions: [] }}
      />

      <div className="split">
        <div className="stack-lg">
          <section className="stack">
            <h2 style={{ fontSize: 18 }}>Popular requests</h2>
            <div className="grid-2">
              {catalog.map((w) => (
                <details key={w.id} className="card">
                  <summary style={{ cursor: "pointer", listStyle: "none" }}>
                    <div className="row-between">
                      <strong>{w.name}</strong>
                      <span className="badge">{w.category}</span>
                    </div>
                    <p className="small muted" style={{ marginTop: 6 }}>
                      {w.summary.split("\n")[0]}
                    </p>
                  </summary>
                  <form action={requestCatalogItem} className="stack" style={{ marginTop: 12 }}>
                    <input type="hidden" name="workflowId" value={w.id} />
                    {w.inputs.map((i) => (
                      <div className="field" key={i.name}>
                        <label htmlFor={`${w.id}-${i.name}`}>{i.label}</label>
                        <input className="input" id={`${w.id}-${i.name}`} name={i.name} required={i.required} />
                      </div>
                    ))}
                    {w.requiresApproval && <span className="xs faint">Needs approval before it's completed.</span>}
                    <button className="btn btn-primary">Submit request</button>
                  </form>
                </details>
              ))}
              <details className="card">
                <summary style={{ cursor: "pointer", listStyle: "none" }}>
                  <strong>Report a problem</strong>
                  <p className="small muted" style={{ marginTop: 6 }}>
                    Something broken or not working? Tell the service desk.
                  </p>
                </summary>
                <form action={createTicket} className="stack" style={{ marginTop: 12 }}>
                  <input type="hidden" name="kind" value="incident" />
                  <div className="field">
                    <label htmlFor="r-title">What's wrong?</label>
                    <input className="input" id="r-title" name="title" required maxLength={200} />
                  </div>
                  <div className="field">
                    <label htmlFor="r-desc">Details</label>
                    <textarea className="textarea" id="r-desc" name="description" />
                  </div>
                  <button className="btn btn-primary">Submit</button>
                </form>
              </details>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h3>My requests</h3>
            </div>
            <div className="list">
              {mine.map((t) => (
                <Link key={t.id} href={`/portal/requests/${t.id}`} className="list-item">
                  <div>
                    <div className="small">
                      <span className="mono faint">{ticketNumber(t)}</span> {t.title}
                    </div>
                    <div className="xs faint">Updated {timeAgo(t.updatedAt)}</div>
                  </div>
                  <StatusBadge status={t.status} />
                </Link>
              ))}
              {mine.length === 0 && <p className="small faint">No requests yet.</p>}
            </div>
          </section>
        </div>
        <aside className="card stack">
          <h3 style={{ fontSize: 14 }}>My devices and apps</h3>
          <div className="list">
            {owned.map((a) => (
              <div key={a.id} className="list-item small">
                <span>
                  <span className="faint" style={{ textTransform: "capitalize" }}>
                    {a.kind}
                  </span>{" "}
                  {a.name}
                </span>
                <span className={`badge ${a.status === "active" ? "" : "badge-red"}`}>{a.status}</span>
              </div>
            ))}
            {owned.length === 0 && <p className="small faint">Nothing on record yet.</p>}
          </div>
        </aside>
      </div>
    </main>
  );
}
