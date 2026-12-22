import { NavLink } from "./NavLink";

const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Overview" },
  { href: "/policy", label: "Policy & rules" },
  { href: "/logs", label: "Request logs" },
  { href: "/review", label: "Review queue" },
  { href: "/tester", label: "Live tester" },
];

export function Sidebar({ orgName, readOnly }: { orgName: string; readOnly: boolean }) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-hairline bg-surface px-3 py-5">
      <div className="px-2">
        <div className="text-sm font-semibold tracking-tight">SentinelGate</div>
        <div className="mt-0.5 truncate text-xs text-ink-muted">{orgName}</div>
      </div>
      <nav className="mt-6 flex flex-col gap-0.5 text-sm" aria-label="Main">
        {NAV.map((item) => (
          <NavLink key={item.href} href={item.href}>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto px-2 text-xs text-ink-muted">
        {readOnly ? "Read-only demo" : "Local admin mode"}
        <div className="mt-1">No sign-in · no user tracking</div>
      </div>
    </aside>
  );
}
