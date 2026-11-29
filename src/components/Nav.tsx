"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icons } from "./Icons";

export type NavItem = { href: string; label: string; icon: keyof typeof Icons; section?: string };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  let lastSection: string | undefined;
  return (
    <>
      {items.map((it) => {
        const active = path === it.href || (it.href !== "/" && path.startsWith(it.href + "/"));
        const header = it.section && it.section !== lastSection ? it.section : null;
        lastSection = it.section;
        return (
          <div key={it.href}>
            {header && <div className="section-label">{header}</div>}
            <Link href={it.href} className="nav-link" aria-current={active ? "page" : undefined}>
              {Icons[it.icon]}
              <span>{it.label}</span>
            </Link>
          </div>
        );
      })}
    </>
  );
}
