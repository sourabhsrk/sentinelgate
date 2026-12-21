import type { VerdictCounts } from "@sentinelgate/db";

/** 1,284 / 12.9K / 4.2M */
export function compactNumber(n: number): string {
  return new Intl.NumberFormat("en", { notation: n >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
}

export function total(c: VerdictCounts): number {
  return c.ALLOW + c.FLAG + c.REDACT + c.BLOCK;
}

/** Share of requests that were stopped or held (block + flag), as a whole percent; null when there's no traffic. */
export function interventionRate(c: VerdictCounts): number | null {
  const t = total(c);
  return t === 0 ? null : Math.round(((c.BLOCK + c.FLAG) / t) * 100);
}

export function formatMs(ms: number | null): string {
  if (ms === null) return "–";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

export function timeAgo(d: Date, now: Date = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
