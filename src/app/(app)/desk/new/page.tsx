import { requireUser } from "@/lib/auth";
import { createTicket } from "@/app/actions/tickets";
import { ASSIGNMENT_GROUPS, PRIORITIES, PRIORITY_LABEL, TICKET_TYPES, TYPE_LABEL } from "@/lib/itsm";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "New ticket" };

export default async function NewTicket({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireUser(["agent", "admin"]);
  const sp = await searchParams;
  return (
    <main className="page" style={{ maxWidth: 860 }}>
      <PageHeader title="New ticket" subtitle="The triage agent will classify incidents and requests automatically." />
      <form action={createTicket} className="card stack">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="type">Type</label>
            <select className="select" id="type" name="type" defaultValue={sp.type ?? "incident"}>
              {TICKET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="priority">Priority</label>
            <select className="select" id="priority" name="priority" defaultValue="p3">
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="title">Title</label>
          <input className="input" id="title" name="title" required maxLength={200} />
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea className="textarea" id="description" name="description" rows={6} />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="group">Assignment group</label>
            <select className="select" id="group" name="group">
              {ASSIGNMENT_GROUPS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="category">Category</label>
            <input className="input" id="category" name="category" placeholder="e.g. Network" />
          </div>
        </div>
        <details>
          <summary className="small muted" style={{ cursor: "pointer" }}>
            Change details (for changes only)
          </summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="risk">Risk</label>
                <select className="select" id="risk" name="risk" defaultValue="medium">
                  <option>low</option>
                  <option>medium</option>
                  <option>high</option>
                </select>
              </div>
              <div />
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
              <textarea className="textarea" id="rollback" name="rollback" />
            </div>
          </div>
        </details>
        <div className="row">
          <button className="btn btn-primary">Create ticket</button>
        </div>
      </form>
    </main>
  );
}
