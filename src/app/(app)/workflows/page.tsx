import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { workflows } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { timeAgo } from "@/lib/itsm";
import { PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "Workflows" };

export default async function WorkflowsPage() {
  await requireUser(["agent", "admin"]);
  const db = await getDb();
  const rows = await db.select().from(workflows).orderBy(desc(workflows.updatedAt));
  return (
    <main className="page">
      <PageHeader title="Workflow Studio" subtitle="Describe a procedure in English. The Workflow Builder compiles it into deterministic, reviewable steps and code.">
        <Link className="btn btn-primary" href="/workflows/new">
          New workflow
        </Link>
      </PageHeader>
      <div className="grid-3">
        {rows.map((w) => (
          <Link key={w.id} href={`/workflows/${w.id}`} className="card stack" style={{ gap: 8 }}>
            <div className="row-between">
              <h3 style={{ fontSize: 15 }}>{w.name}</h3>
              <StatusBadge status={w.status} />
            </div>
            <p className="small muted">{w.summary.split("\n")[0]}</p>
            <div className="row xs faint">
              <span>v{w.version}</span>
              <span>·</span>
              <span>{w.steps.length} steps</span>
              <span>·</span>
              <span>{w.category}</span>
              <span>·</span>
              <span>{timeAgo(w.updatedAt)}</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
