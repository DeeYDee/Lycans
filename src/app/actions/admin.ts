"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { sessions, users, type Role } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function setUserRole(form: FormData) {
  const admin = await requireUser(["admin"]);
  const db = await getDb();
  const id = Number(form.get("userId"));
  const role = String(form.get("role")) as Role;
  if (!["employee", "agent", "admin"].includes(role)) throw new Error("Invalid role");
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw new Error("Not found");
  if (u.id === admin.id && role !== "admin") {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(and(eq(users.role, "admin"), ne(users.id, admin.id)));
    if (n === 0) throw new Error("You are the only admin. Make someone else an admin first.");
  }
  await db.update(users).set({ role }).where(eq(users.id, id));
  await db.delete(sessions).where(eq(sessions.userId, id)); // force re-login with new rights
  await audit(db, { actorId: admin.id, actorType: "user", actorLabel: admin.email, action: "user.role_change", targetType: "user", targetId: id, severity: "high", details: { from: u.role, to: role } });
  revalidatePath("/governance");
}

export async function setUserActive(form: FormData) {
  const admin = await requireUser(["admin"]);
  const db = await getDb();
  const id = Number(form.get("userId"));
  if (id === admin.id) throw new Error("You can't deactivate yourself.");
  const active = form.get("active") === "true";
  await db.update(users).set({ active }).where(eq(users.id, id));
  if (!active) await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(db, { actorId: admin.id, actorType: "user", actorLabel: admin.email, action: active ? "user.activate" : "user.deactivate", targetType: "user", targetId: id, severity: "high" });
  revalidatePath("/governance");
}
