import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { assets, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { timeAgo } from "@/lib/itsm";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Context Graph" };

const STALE_MS = 15 * 60_000 * 4 * 24; // flag records not seen for a day

export default async function GraphPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser(["agent", "admin"]);
  const q = ((await searchParams).q ?? "").toLowerCase();
  const db = await getDb();
  const rows = await db.select({ a: assets, owner: users.name, dept: users.department }).from(assets).leftJoin(users, eq(users.id, assets.ownerId)).orderBy(asc(users.name));
  const filtered = q ? rows.filter((r) => `${r.a.name} ${r.owner} ${r.dept} ${r.a.kind} ${r.a.source}`.toLowerCase().includes(q)) : rows;
  const sources = [...new Set(rows.map((r) => r.a.source))].map((s) => {
    const of = rows.filter((r) => r.a.source === s);
    const newest = of.reduce((m, r) => Math.max(m, r.a.lastSeenAt.getTime()), 0);
    return { s, n: of.length, newest: new Date(newest) };
  });

  return (
    <main className="page">
      <PageHeader title="Context Graph" subtitle="Who has which devices and apps, where each fact came from and how fresh it is." />
      <section className="grid-3">
        {sources.map((s) => (
          <div key={s.s} className="kpi">
            <span className="label">{s.s}</span>
            <span className="value" style={{ fontSize: 22 }}>
              {s.n}
            </span>
            <span className="xs faint">records · last sync {timeAgo(s.newest)}</span>
          </div>
        ))}
      </section>
      <div className="alert alert-info small">
        Sources marked (demo) are sample data. Live Okta, Jamf and Intune connectors are on the roadmap; workflow grants appear here instantly with source &quot;Lycans workflow&quot;.
      </div>
      <form className="row">
        <input className="input" name="q" defaultValue={q} placeholder="Filter: e.g. Figma, Sales, laptop" style={{ maxWidth: 420 }} />
        <button className="btn">Filter</button>
      </form>
      <div className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Department</th>
              <th>Type</th>
              <th>Name</th>
              <th>Status</th>
              <th>Source</th>
              <th>Last seen</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(({ a, owner, dept }) => (
              <tr key={a.id}>
                <td>{owner ?? "Unassigned"}</td>
                <td className="muted">{dept}</td>
                <td style={{ textTransform: "capitalize" }}>{a.kind}</td>
                <td>
                  {a.name} {a.identifier && <span className="mono faint xs">{a.identifier}</span>}
                </td>
                <td>
                  <span className={`badge ${a.status === "active" ? "badge-green" : "badge-red"}`}>{a.status}</span>
                </td>
                <td className="muted">{a.source}</td>
                <td>
                  <span className={Date.now() - a.lastSeenAt.getTime() > STALE_MS ? "badge badge-amber" : "faint"}>{timeAgo(a.lastSeenAt)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
