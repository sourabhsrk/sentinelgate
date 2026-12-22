import Image from "next/image";
import logo from "@/assets/logo-mark.png";
import { NavLink } from "./NavLink";

const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Overview" },
  { href: "/policy", label: "Policy & rules" },
  { href: "/logs", label: "Request logs" },
  { href: "/review", label: "Review queue" },
  { href: "/tester", label: "Live tester" },
  { href: "/arena", label: "Jailbreak Arena" },
];

export function Sidebar({ orgName, readOnly }: { orgName: string; readOnly: boolean }) {
  return (
    <aside className="flex shrink-0 flex-col border-b border-hairline bg-surface px-3 py-3 md:w-56 md:border-r md:border-b-0 md:py-5">
      <div className="flex items-center gap-2.5 px-2">
        <Image src={logo} alt="" className="h-10 w-auto shrink-0" priority />
        <div className="min-w-0">
          <div className="text-base font-semibold tracking-tight">SentinelGate</div>
          <div className="truncate text-xs text-ink-muted">{orgName}</div>
        </div>
      </div>
      <nav className="mt-2 flex flex-wrap gap-0.5 text-sm md:mt-6 md:flex-col" aria-label="Main">
        {NAV.map((item) => (
          <NavLink key={item.href} href={item.href}>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto hidden px-2 text-xs md:block text-ink-muted">
        {readOnly ? "Read-only demo" : "Local admin mode"}
        <div className="mt-1">No sign-in · no user tracking</div>
      </div>
    </aside>
  );
}
