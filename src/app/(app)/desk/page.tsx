import Link from "next/link";
import { and, desc, eq, ilike, inArray, notInArray, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { tickets, users, type TicketType } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { OPEN_STATUSES, TICKET_TYPES, TYPE_LABEL, ticketNumber, timeAgo } from "@/lib/itsm";
import { PageHeader, PriorityBadge, SlaBadge, StatusBadge, AiBadge } from "@/components/ui";

export const metadata = { title: "Service Desk" };

type SP = Promise<{ type?: string; view?: string; q?: string }>;

export default async function DeskPage({ searchParams }: { searchParams: SP }) {
  const user = await requireUser(["agent", "admin"]);
  const sp = await searchParams;
  const db = await getDb();
  const view = sp.view ?? "open";
  const where: SQL[] = [];
  if (sp.type && TICKET_TYPES.includes(sp.type as TicketType)) where.push(eq(tickets.type, sp.type as TicketType));
  if (view === "open") where.push(inArray(tickets.status, OPEN_STATUSES));
  if (view === "mine") where.push(and(eq(tickets.assigneeId, user.id), inArray(tickets.status, OPEN_STATUSES))!);
  if (view === "unassigned") where.push(and(inArray(tickets.status, OPEN_STATUSES), eq(tickets.status, "new"))!);
  if (view === "resolved") where.push(notInArray(tickets.status, OPEN_STATUSES));
  if (sp.q) where.push(or(ilike(tickets.title, `%${sp.q}%`), ilike(tickets.description, `%${sp.q}%`))!);

  const rows = await db
    .select({ t: tickets, requester: users.name })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.requesterId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(tickets.createdAt))
    .limit(200);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type: sp.type, view, q: sp.q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/desk?${p.toString()}`;
  };

  return (
    <main className="page">
      <PageHeader title="Service Desk" subtitle="Incidents, requests, problems and changes in one queue.">
        <Link href="/desk/new" className="btn btn-primary">
          New ticket
        </Link>
      </PageHeader>

      <div className="row-between">
        <div className="tabs" role="tablist">
          {[
            ["open", "Open"],
            ["mine", "Assigned to me"],
            ["unassigned", "New"],
            ["resolved", "Resolved"],
            ["all", "All"],
          ].map(([k, label]) => (
            <Link key={k} className="tab" href={qs({ view: k })} aria-current={view === k ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </div>
        <div className="row">
          <Link className={`badge ${!sp.type ? "badge-green" : ""}`} href={qs({ type: undefined })}>
            All types
          </Link>
          {TICKET_TYPES.map((t) => (
            <Link key={t} className={`badge ${sp.type === t ? "badge-green" : ""}`} href={qs({ type: t })}>
              {TYPE_LABEL[t]}
            </Link>
          ))}
        </div>
      </div>

      <div className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Number</th>
              <th>Title</th>
              <th>Requester</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Group</th>
              <th>SLA</th>
              <th>Opened</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ t, requester }) => (
              <tr key={t.id}>
                <td className="mono">
                  <Link className="link" href={`/desk/${t.id}`}>
                    {ticketNumber(t)}
                  </Link>
                </td>
                <td>
                  <Link href={`/desk/${t.id}`}>{t.title}</Link>
                  {t.resolvedByAi && (
                    <span style={{ marginLeft: 8 }}>
                      <AiBadge label="Resolved by Assistant" />
                    </span>
                  )}
                </td>
                <td className="muted">{requester}</td>
                <td>
                  <PriorityBadge priority={t.priority} />
                </td>
                <td>
                  <StatusBadge status={t.status} />
                </td>
                <td className="muted">{t.assignmentGroup}</td>
                <td>
                  <SlaBadge {...t} />
                </td>
                <td className="faint">{timeAgo(t.createdAt)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="empty">
                  Nothing here. Nice work.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
