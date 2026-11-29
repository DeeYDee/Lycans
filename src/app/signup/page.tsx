import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { SignupForm } from "@/components/AuthForms";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  const u = await getCurrentUser();
  if (u) redirect("/");
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  return (
    <main className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1 style={{ fontSize: 22 }}>Create your account</h1>
        <SignupForm firstUser={n === 0} />
      </div>
    </main>
  );
}
