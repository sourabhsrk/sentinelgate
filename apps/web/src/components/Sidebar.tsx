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
      <div className="px-2">
        <div className="text-sm font-semibold tracking-tight">SentinelGate</div>
        <div className="mt-0.5 truncate text-xs text-ink-muted">{orgName}</div>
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
