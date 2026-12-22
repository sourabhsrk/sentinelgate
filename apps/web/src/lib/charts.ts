import type { DailyVerdictCount, Verdict } from "@sentinelgate/db";

/** Stack order, bottom to top. Neighbours were checked for color-blind separation: keep the order. */
export const STACK: { verdict: Verdict; label: string; color: string }[] = [
  { verdict: "ALLOW", label: "Allow", color: "var(--good)" },
  { verdict: "REDACT", label: "Redact", color: "var(--info)" },
  { verdict: "FLAG", label: "Flag", color: "var(--warning)" },
  { verdict: "BLOCK", label: "Block", color: "var(--critical)" },
];

export interface DayBucket {
  day: string;
  counts: Record<Verdict, number>;
  total: number;
}

/** One bucket per UTC day ending today; days without traffic are zeros, so gaps show as gaps. */
export function fillDays(rows: DailyVerdictCount[], days: number, now: Date = new Date()): DayBucket[] {
  const buckets = Array.from({ length: days }, (_, i): DayBucket => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1 - i)));
    return { day: d.toISOString().slice(0, 10), counts: { ALLOW: 0, REDACT: 0, FLAG: 0, BLOCK: 0 }, total: 0 };
  });
  const byDay = new Map(buckets.map((b) => [b.day, b]));
  for (const r of rows) {
    const b = byDay.get(r.day);
    if (!b) continue;
    b.counts[r.verdict] += r.count;
    b.total += r.count;
  }
  return buckets;
}

/** Clean whole-number axis: 0, step, … up to at least `max`, with at most 5 ticks. */
export function axisTicks(max: number): number[] {
  const top = Math.max(1, Math.ceil(max));
  const pow = 10 ** Math.floor(Math.log10(top));
  const step = [0.1, 0.2, 0.5, 1, 2, 5].map((m) => m * pow).find((s) => s >= 1 && Number.isInteger(s) && top / s <= 4) ?? pow;
  return Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step);
}

/** "21 Dec" from a YYYY-MM-DD day. */
export function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function percent(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}
