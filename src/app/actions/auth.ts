"use server";
import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  createSession,
  destroySession,
  getCurrentUser,
  hashPassword,
  passwordProblem,
  verifyPassword,
} from "@/lib/auth";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; ok?: string } | undefined;

// A real hash so unknown emails take the same time as wrong passwords.
const DUMMY_HASH = "$2b$12$0nvYQ4NZJeu1SSyk.hXkhushtXZEcnVVeTSoTUwbhvFPiM08QN4QW";

const norm = (e: FormDataEntryValue | null) => String(e ?? "").trim().toLowerCase();

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = norm(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.email, email));

  if (!u) {
    await verifyPassword(password, DUMMY_HASH);
    await audit(db, { actorType: "user", actorLabel: email, action: "auth.login", outcome: "failure", severity: "low", details: { reason: "unknown_email" } });
    return { error: "Email or password is incorrect." };
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) {
    return { error: `Too many attempts. Try again in ${LOCKOUT_MINUTES} minutes.` };
  }
  const ok = u.active && (await verifyPassword(password, u.passwordHash));
  if (!ok) {
    const failed = u.failedLogins + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await db
      .update(users)
      .set({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : null })
      .where(eq(users.id, u.id));
    await audit(db, {
      actorId: u.id,
      actorType: "user",
      actorLabel: u.email,
      action: lock ? "auth.lockout" : "auth.login",
      outcome: "failure",
      severity: lock ? "high" : "low",
    });
    return { error: lock ? `Too many attempts. Account locked for ${LOCKOUT_MINUTES} minutes.` : "Email or password is incorrect." };
  }
  await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, u.id));
  await createSession(u.id);
  await audit(db, { actorId: u.id, actorType: "user", actorLabel: u.email, action: "auth.login" });
  redirect(u.role === "employee" ? "/portal" : "/home");
}

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const email = norm(form.get("email"));
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  const department = String(form.get("department") ?? "").trim().slice(0, 60) || "General";
  const password = String(form.get("password") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  if (!name) return { error: "Enter your name." };
  const pwErr = passwordProblem(password);
  if (pwErr) return { error: pwErr };

  const allowed = (process.env.ALLOWED_SIGNUP_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length && !allowed.includes(email.split("@")[1])) {
    return { error: "Sign-up is limited to company email addresses." };
  }

  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(users);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) return { error: "An account with this email already exists. Sign in instead." };

  // The very first account becomes the administrator.
  const role = n === 0 ? "admin" : "employee";
  const [u] = await db
    .insert(users)
    .values({ email, name, department, role, passwordHash: await hashPassword(password) })
    .returning();
  await audit(db, {
    actorId: u.id,
    actorType: "user",
    actorLabel: email,
    action: "auth.signup",
    severity: role === "admin" ? "medium" : "info",
    details: { role },
  });
  await createSession(u.id);
  redirect(role === "employee" ? "/portal" : "/home");
}

export async function logout() {
  const u = await getCurrentUser();
  if (u) {
    const db = await getDb();
    await audit(db, { actorId: u.id, actorType: "user", actorLabel: u.email, action: "auth.logout" });
  }
  await destroySession();
  redirect("/login");
}
