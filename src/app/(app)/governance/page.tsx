import Link from "next/link";
import { asc, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, auditEvents, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { AI_MODEL, aiEnabled } from "@/lib/ai/client";
import { timeAgo } from "@/lib/itsm";
import { setUserActive, setUserRole } from "@/app/actions/admin";
import { PageHeader, StatusBadge } from "@/components/ui";
import { ApprovalButtons } from "@/components/ApprovalButtons";

export const metadata = { title: "Governance" };

const TABS = [
  ["audit", "Audit log"],
  ["access", "Roles & access"],
  ["approvals", "Publish gate & approvals"],
  ["ai", "AI controls"],
] as const;

export default async function GovernancePage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const me = await requireUser(["admin"]);
  const sp = await searchParams;
  const tab = sp.tab ?? "audit";
  const db = await getDb();

  return (
    <main className="page">
      <PageHeader title="Governance" subtitle="Who can do what, who approved it, and an immutable record of every action by people and AI.">
        <a className="btn" href="/api/audit/export">
          Export audit (OCSF JSON)
        </a>
      </PageHeader>
      <div className="tabs">
        {TABS.map(([k, l]) => (
          <Link key={k} className="tab" href={`/governance?tab=${k}`} aria-current={tab === k ? "page" : undefined}>
            {l}
          </Link>
        ))}
      </div>
      {tab === "audit" && <Audit q={sp.q} />}
      {tab === "access" && <Access meId={me.id} />}
      {tab === "approvals" && <Approvals />}
      {tab === "ai" && <AiControls />}
    </main>
  );

  async function Audit({ q }: { q?: string }) {
    const rows = await db
      .select()
      .from(auditEvents)
      .where(q ? or(ilike(auditEvents.action, `%${q}%`), ilike(auditEvents.actorLabel, `%${q}%`), ilike(auditEvents.targetId, `%${q}%`)) : undefined)
      .orderBy(desc(auditEvents.time))
      .limit(200);
    return (
      <>
        <form className="row">
          <input className="input" name="q" defaultValue={q} placeholder="Filter by action, actor or target" style={{ maxWidth: 420 }} />
          <input type="hidden" name="tab" value="audit" />
          <button className="btn">Filter</button>
          <span className="xs faint">Append-only: the database blocks edits and deletes.</span>
        </form>
        <div className="card card-flush table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Outcome</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="faint xs" title={r.time.toISOString()}>
                    {timeAgo(r.time)}
                  </td>
                  <td className="small">
                    <span className={`badge ${r.actorType === "ai" ? "badge-ai" : ""}`}>{r.actorType}</span> {r.actorLabel}
                  </td>
                  <td className="mono xs">{r.action}</td>
                  <td className="xs muted">
                    {r.targetType} {r.targetId}
                  </td>
                  <td>
                    <span className={`badge ${r.outcome === "success" ? "" : "badge-red"}`}>{r.outcome}</span>
                  </td>
                  <td className="mono xs faint" style={{ maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {JSON.stringify(r.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  async function Access({ meId }: { meId: number }) {
    const rows = await db.select().from(users).orderBy(asc(users.name));
    return (
      <div className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Department</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td className="muted">{u.email}</td>
                <td className="muted">{u.department}</td>
                <td>
                  <form action={setUserRole} className="row">
                    <input type="hidden" name="userId" value={u.id} />
                    <select className="select" name="role" defaultValue={u.role} style={{ width: 130 }}>
                      <option value="employee">Employee</option>
                      <option value="agent">Agent</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button className="btn btn-sm">Save</button>
                  </form>
                </td>
                <td>
                  {u.id === meId ? (
                    <span className="badge badge-green">You</span>
                  ) : (
                    <form action={setUserActive}>
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="active" value={u.active ? "false" : "true"} />
                      <button className={`btn btn-sm ${u.active ? "" : "btn-primary"}`}>{u.active ? "Deactivate" : "Activate"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  async function Approvals() {
    const rows = await db.select({ a: approvals, who: users.name }).from(approvals).leftJoin(users, eq(users.id, approvals.requestedBy)).orderBy(desc(approvals.createdAt)).limit(100);
    return (
      <div className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Kind</th>
              <th>Requested by</th>
              <th>Approver</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ a, who }) => (
              <tr key={a.id}>
                <td>{a.title}</td>
                <td className="mono xs">{a.kind}</td>
                <td className="muted">{who ?? "AI / system"}</td>
                <td className="muted">{a.approverRole}</td>
                <td>
                  <StatusBadge status={a.status} />
                </td>
                <td>{a.status === "pending" && <ApprovalButtons approvalId={a.id} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  async function AiControls() {
    return (
      <div className="grid-2">
        <section className="card stack">
          <h3>Agent status</h3>
          <div className="row-between small">
            <span>Anthropic API</span>
            <span className={`badge ${aiEnabled() ? "badge-green" : "badge-amber"}`}>{aiEnabled() ? "Connected" : "Not configured"}</span>
          </div>
          <div className="row-between small">
            <span>Model</span>
            <span className="mono xs">{AI_MODEL}</span>
          </div>
          <div className="row-between small">
            <span>Refusal fallback</span>
            <span className="badge">Server-side, on</span>
          </div>
        </section>
        <section className="card stack">
          <h3>Guardrails in force</h3>
          <ul className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
            <li>Agents can read, but every change runs through a published, reviewed workflow.</li>
            <li>The Assistant only proposes actions. The employee must press Confirm.</li>
            <li>Workflows use a fixed action catalogue. Unknown actions are refused at runtime.</li>
            <li>Publishing needs a second person (four-eyes) and a passing sandbox test.</li>
            <li>Knowledge marked &quot;Agents only&quot; is never shown to employees.</li>
            <li>Every AI reply, triage, suggestion and run is in the audit log, with the model used.</li>
          </ul>
        </section>
      </div>
    );
  }
}
