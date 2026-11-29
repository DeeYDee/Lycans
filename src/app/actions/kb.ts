"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { kbArticles } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function saveArticle(form: FormData) {
  const user = await requireUser(["agent", "admin"]);
  const db = await getDb();
  const id = Number(form.get("id") || 0);
  const values = {
    title: String(form.get("title") ?? "").trim().slice(0, 200),
    body: String(form.get("body") ?? "").slice(0, 20000),
    category: String(form.get("category") ?? "General").trim().slice(0, 60) || "General",
    visibility: (form.get("visibility") === "agents" ? "agents" : "all") as "agents" | "all",
    published: form.get("published") === "on",
    updatedAt: new Date(),
  };
  if (!values.title || !values.body) throw new Error("Title and body are required.");
  let articleId = id;
  if (id) await db.update(kbArticles).set(values).where(eq(kbArticles.id, id));
  else articleId = (await db.insert(kbArticles).values({ ...values, authorId: user.id }).returning())[0].id;
  await audit(db, { actorId: user.id, actorType: "user", actorLabel: user.email, action: id ? "kb.update" : "kb.create", targetType: "kb_article", targetId: articleId });
  redirect(`/kb/${articleId}`);
}
