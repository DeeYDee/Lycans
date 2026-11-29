import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { approvals, ticketComments, tickets, workflowRuns } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { TYPE_LABEL, ticketNumber, timeAgo } from "@/lib/itsm";
import { addComment } from "@/app/actions/tickets";
import { AiBadge, StatusBadge } from "@/components/ui";

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const db = await getDb();
  const [t] = await db.select().from(tickets).where(eq(tickets.id, Number(id)));
  if (!t || (t.requesterId !== user.id && user.role === "employee")) notFound();
  const comments = (await db.select().from(ticketComments).where(eq(ticketComments.ticketId, t.id)).orderBy(asc(ticketComments.createdAt))).filter((c) => !c.internal);
  const [run] = await db.select().from(workflowRuns).where(eq(workflowRuns.ticketId, t.id)).limit(1);
  const [appr] = run ? await db.select().from(approvals).where(and(eq(approvals.kind, "workflow_run"), eq(approvals.targetId, run.id))) : [];

  return (
    <main className="page" style={{ maxWidth: 900 }}>
      <div className="row small muted">
        <Link href="/portal" className="link">
          Help
        </Link>
        <span>/</span>
        <span className="mono">{ticketNumber(t)}</span>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <h1 style={{ fontSize: 24 }}>{t.title}</h1>
        <div className="row">
          <span className="badge">{TYPE_LABEL[t.type]}</span>
          <StatusBadge status={t.status} />
          <span className="badge">Team: {t.assignmentGroup}</span>
        </div>
      </div>
      {appr && (
        <div className={`alert ${appr.status === "pending" ? "alert-warn" : appr.status === "approved" ? "alert-ok" : "alert-error"}`}>
          Approval by an {appr.approverRole}: {appr.status}.
        </div>
      )}
      {t.description && <p className="card prose">{t.description}</p>}
      <div className="timeline">
        {comments.map((c) => (
          <div key={c.id} className={`entry ${c.isAi ? "ai" : ""}`}>
            <div className="meta">
              <strong style={{ color: "var(--text)" }}>{c.authorLabel || "Service desk"}</strong>
              {c.isAi && <AiBadge />}
              <span>{timeAgo(c.createdAt)}</span>
            </div>
            <div className="body">{c.body}</div>
          </div>
        ))}
      </div>
      <form action={addComment} className="card stack">
        <input type="hidden" name="ticketId" value={t.id} />
        <label className="label" htmlFor="body">
          Add a comment
        </label>
        <textarea className="textarea" id="body" name="body" required />
        <div className="row">
          <button className="btn btn-primary">Send</button>
        </div>
      </form>
    </main>
  );
}
