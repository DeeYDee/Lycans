import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Logo } from "@/components/Logo";
import { Nav, type NavItem } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Icons } from "@/components/Icons";
import { aiEnabled } from "@/lib/ai/client";
import { logout } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const staff = user.role !== "employee";

  const items: NavItem[] = staff
    ? [
        { href: "/home", label: "Home", icon: "home", section: "Operate" },
        { href: "/desk", label: "Service Desk", icon: "desk", section: "Operate" },
        { href: "/changes", label: "Changes", icon: "change", section: "Operate" },
        { href: "/signals", label: "Signals", icon: "signal", section: "Operate" },
        { href: "/kb", label: "Knowledge", icon: "kb", section: "Build" },
        { href: "/workflows", label: "Workflows", icon: "workflow", section: "Build" },
        { href: "/graph", label: "Context Graph", icon: "graph", section: "Build" },
        ...(user.role === "admin" ? [{ href: "/governance", label: "Governance", icon: "shield", section: "Control" } as NavItem] : []),
        { href: "/portal", label: "Employee Portal", icon: "portal", section: "Employee" },
      ]
    : [{ href: "/portal", label: "Help", icon: "portal" }];

  return (
    <div className="shell">
      <aside className="rail" aria-label="Main navigation">
        <Link href={staff ? "/home" : "/portal"} className="brand">
          <Logo />
        </Link>
        <Nav items={items} />
        <div className="spacer" />
        <div className="rail-footer stack" style={{ gap: 8, padding: "8px" }}>
          <span className={`badge ${aiEnabled() ? "badge-green" : "badge-amber"}`} title={aiEnabled() ? "AI agents are on" : "Add ANTHROPIC_API_KEY to turn agents on"}>
            <span className="dot" /> {aiEnabled() ? "AI agents on" : "AI agents off"}
          </span>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <form action={staff ? "/desk" : "/portal"} className="search" role="search">
            <input className="input" name="q" placeholder={staff ? "Search tickets…" : "Search help…"} aria-label="Search" />
          </form>
          <div style={{ flex: 1 }} />
          <span className="badge env-badge" title="Environment">
            {process.env.NODE_ENV === "production" ? "Production" : "Development"}
          </span>
          <ThemeToggle />
          <div className="row small" style={{ gap: 10 }}>
            <div className="user-meta" style={{ textAlign: "right", lineHeight: 1.2 }}>
              <div>{user.name}</div>
              <div className="faint xs" style={{ textTransform: "capitalize" }}>
                {user.role}
              </div>
            </div>
            <form action={logout}>
              <button className="btn btn-icon btn-ghost" aria-label="Sign out" title="Sign out">
                <span style={{ width: 16, height: 16, display: "inline-flex" }}>{Icons.logout}</span>
              </button>
            </form>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
