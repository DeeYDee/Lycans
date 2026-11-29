import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { kbArticles } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { timeAgo } from "@/lib/itsm";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Knowledge" };

export default async function KbPage() {
  await requireUser(["agent", "admin"]);
  const db = await getDb();
  const rows = await db.select().from(kbArticles).orderBy(desc(kbArticles.updatedAt));
  return (
    <main className="page">
      <PageHeader title="Knowledge base" subtitle="The Assistant and Copilot answer from these articles, and respect who can read each one.">
        <Link className="btn btn-primary" href="/kb/new">
          New article
        </Link>
      </PageHeader>
      <div className="card card-flush table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Category</th>
              <th>Visible to</th>
              <th>Status</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link className="link" href={`/kb/${a.id}`}>
                    {a.title}
                  </Link>
                </td>
                <td className="muted">{a.category}</td>
                <td>
                  <span className={`badge ${a.visibility === "agents" ? "badge-amber" : ""}`}>{a.visibility === "agents" ? "Agents only" : "Everyone"}</span>
                </td>
                <td>
                  <span className={`badge ${a.published ? "badge-green" : ""}`}>{a.published ? "Published" : "Draft"}</span>
                </td>
                <td className="faint">{timeAgo(a.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
