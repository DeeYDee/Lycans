import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForms";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const u = await getCurrentUser();
  if (u) redirect(u.role === "employee" ? "/portal" : "/home");
  return (
    <main className="auth-wrap">
      <div style={{ position: "fixed", top: 16, right: 16 }}>
        <ThemeToggle />
      </div>
      <div className="auth-card">
        <Logo />
        <div>
          <h1 style={{ fontSize: 22 }}>Sign in</h1>
          <p className="muted small" style={{ marginTop: 4 }}>
            AI-native IT service management.
          </p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
