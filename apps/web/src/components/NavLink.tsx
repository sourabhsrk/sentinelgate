"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-md px-2 py-1.5 font-medium ${active ? "bg-accent/15 text-accent" : "text-ink-muted hover:bg-bg hover:text-ink"}`}
    >
      {children}
    </Link>
  );
}
