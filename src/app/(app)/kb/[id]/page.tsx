import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { kbArticles } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { saveArticle } from "@/app/actions/kb";
import { PageHeader } from "@/components/ui";

export default async function KbArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(["agent", "admin"]);
  const { id } = await params;
  const db = await getDb();
  const a = id === "new" ? null : (await db.select().from(kbArticles).where(eq(kbArticles.id, Number(id))))[0];
  if (id !== "new" && !a) notFound();
  return (
    <main className="page" style={{ maxWidth: 900 }}>
      <PageHeader title={a ? "Edit article" : "New article"} />
      <form action={saveArticle} className="card stack">
        {a && <input type="hidden" name="id" value={a.id} />}
        <div className="field">
          <label htmlFor="title">Title</label>
          <input className="input" id="title" name="title" defaultValue={a?.title} required />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="category">Category</label>
            <input className="input" id="category" name="category" defaultValue={a?.category ?? "General"} />
          </div>
          <div className="field">
            <label htmlFor="visibility">Who can read it</label>
            <select className="select" id="visibility" name="visibility" defaultValue={a?.visibility ?? "all"}>
              <option value="all">Everyone (employees and agents)</option>
              <option value="agents">Agents only (internal runbook)</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="body">Article</label>
          <textarea className="textarea" id="body" name="body" rows={14} defaultValue={a?.body} required />
        </div>
        <div className="row-between">
          <label className="checkbox">
            <input type="checkbox" name="published" defaultChecked={a?.published ?? true} /> Published
          </label>
          <button className="btn btn-primary">Save article</button>
        </div>
      </form>
    </main>
  );
}
