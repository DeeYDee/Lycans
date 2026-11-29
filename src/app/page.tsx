import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function Index() {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  redirect(u.role === "employee" ? "/portal" : "/home");
}
