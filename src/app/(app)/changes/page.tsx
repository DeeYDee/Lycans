import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, tickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ticketNumber } from "@/lib/itsm";
import { PageHeader, PriorityBadge, StatusBadge } from "@/components/ui";
import { ApprovalButtons } from "@/components/ApprovalButtons";

export const metadata = { title: "Changes" };

export default async function ChangesPage() {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const rows = await db.select().from(tickets).where(eq(tickets.type, "change")).orderBy(asc(tickets.plannedStart));
  const pending = await db.select().from(approvals).where(and(eq(approvals.kind, "change"), eq(approvals.status, "pending")));
  const pendingBy = new Map(pending.map((p) => [p.targetId, p]));
  const upcoming = rows.filter((r) => r.plannedStart && ["approved", "scheduled", "awaiting_approval"].includes(r.status));
  const fmt = (d: Date | null) => (d ? d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Not scheduled");

  return (
    <main className="page">
      <PageHeader title="Change management" subtitle="Plan, approve (CAB) and schedule changes with a rollback plan for each.">
        <Link className="btn btn-primary" href="/desk/new?type=change">
          New change
        </Link>
      </PageHeader>
      <section className="card">
        <div className="card-header">
          <h3>Change calendar</h3>
          <span className="xs faint">Upcoming windows</span>
        </div>
        <div className="list">
          {upcoming.map((c) => (
            <div key={c.id} className="list-item">
              <div>
                <Link href={`/desk/${c.id}`} className="link">
                  {ticketNumber(c)} {c.title}
                </Link>
                <div className="xs faint">
                  {fmt(c.plannedStart)} to {fmt(c.plannedEnd)} · risk {c.risk}
                </div>
              </div>
              <StatusBadge status={c.status} />
            </div>
          ))}
          {upcoming.length === 0 && <p className="small faint">No changes scheduled.</p>}
        </div>
      </section>
      <section className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Number</th>
              <th>Title</th>
              <th>Risk</th>
              <th>Priority</th>
              <th>Status</th>
              <th>CAB</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const p = pendingBy.get(c.id);
              return (
                <tr key={c.id}>
                  <td className="mono">
                    <Link className="link" href={`/desk/${c.id}`}>
                      {ticketNumber(c)}
                    </Link>
                  </td>
                  <td>{c.title}</td>
                  <td>
                    <span className={`badge ${c.risk === "high" ? "badge-red" : c.risk === "medium" ? "badge-amber" : ""}`}>{c.risk}</span>
                  </td>
                  <td>
                    <PriorityBadge priority={c.priority} />
                  </td>
                  <td>
                    <StatusBadge status={c.status} />
                  </td>
                  <td>{p && (user.role === "admin" || p.approverRole === "agent") ? <ApprovalButtons approvalId={p.id} /> : p ? <span className="small faint">Waiting for admin</span> : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}
