import type { Verdict } from "@sentinelgate/db";

// Status color never carries meaning alone: every badge has an icon and a text label.
const STYLE: Record<Verdict, { label: string; icon: string; color: string }> = {
  ALLOW: { label: "Allow", icon: "✓", color: "var(--good)" },
  FLAG: { label: "Flag", icon: "!", color: "var(--warning)" },
  REDACT: { label: "Redact", icon: "✎", color: "var(--serious)" },
  BLOCK: { label: "Block", icon: "✕", color: "var(--critical)" },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const s = STYLE[verdict];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span
        aria-hidden
        className="inline-flex size-4 items-center justify-center rounded-full text-[10px] leading-none font-bold"
        style={{ background: s.color, color: verdict === "FLAG" ? "#0b0b0b" : "#ffffff" }}
      >
        {s.icon}
      </span>
      {s.label}
    </span>
  );
}
