"use client";

import { useState } from "react";
import { STACK, axisTicks, dayLabel, percent, type DayBucket } from "@/lib/charts";

const PLOT_HEIGHT = 176;

/** Requests per day, stacked by verdict. Hover or focus a day for its numbers; the same numbers are in the table below. */
export function VerdictChart({ days }: { days: DayBucket[] }) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(Math.max(...days.map((d) => d.total)));
  const top = ticks[ticks.length - 1]!;
  const empty = days.every((d) => d.total === 0);

  return (
    <figure className="rounded-lg border border-hairline bg-surface p-4">
      <figcaption>
        <h2 className="text-sm font-semibold">Requests per day</h2>
        <p className="mt-0.5 text-xs text-ink-muted">Last {days.length} days by verdict. Days are in UTC.</p>
      </figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted" aria-label="Legend">
        {STACK.map((s) => (
          <li key={s.verdict} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </li>
        ))}
      </ul>

      {empty ? (
        <p className="py-16 text-center text-sm text-ink-muted">No requests in the last {days.length} days.</p>
      ) : (
        <div className="mt-5 flex gap-2">
          <div aria-hidden className="relative w-7 shrink-0 text-right text-[11px] text-ink-muted" style={{ height: PLOT_HEIGHT }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div aria-hidden className="absolute inset-x-0 top-0" style={{ height: PLOT_HEIGHT }}>
              {ticks.map((t) => (
                <span key={t} className="absolute inset-x-0 h-px bg-hairline" style={{ bottom: `${(t / top) * 100}%` }} />
              ))}
            </div>
            <ol className="relative flex">
              {days.map((d, i) => (
                <li key={d.day} className="relative min-w-0 flex-1">
                  <div
                    tabIndex={0}
                    role="img"
                    aria-label={`${dayLabel(d.day)}: ${d.total} requests. ${STACK.map((s) => `${s.label} ${d.counts[s.verdict]}`).join(", ")}`}
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className={`flex items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-accent ${active === i ? "bg-hairline" : ""}`}
                    style={{ height: PLOT_HEIGHT }}
                  >
                    <Column day={d} top={top} />
                  </div>
                  <div aria-hidden className="mt-1.5 text-center text-[11px] whitespace-nowrap text-ink-muted">
                    {(days.length - 1 - i) % 3 === 0 ? dayLabel(d.day) : "\u00a0"}
                  </div>
                  {active === i ? <Tooltip day={d} alignRight={i >= days.length / 2} /> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-ink-muted">Show as table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-right">
            <thead className="text-ink-muted">
              <tr>
                <th className="py-1 text-left font-medium">Day (UTC)</th>
                {STACK.map((s) => <th key={s.verdict} className="px-2 py-1 font-medium">{s.label}</th>)}
                <th className="px-2 py-1 font-medium">Total</th>
                <th className="py-1 font-medium">Block rate</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className="border-t border-hairline">
                  <td className="py-1 text-left whitespace-nowrap">{dayLabel(d.day)}</td>
                  {STACK.map((s) => <td key={s.verdict} className="px-2 py-1">{d.counts[s.verdict]}</td>)}
                  <td className="px-2 py-1">{d.total}</td>
                  <td className="py-1">{blockRate(d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function blockRate(d: DayBucket): string {
  const p = percent(d.counts.BLOCK, d.total);
  return p === null ? "–" : `${p}%`;
}

function Column({ day, top }: { day: DayBucket; top: number }) {
  if (day.total === 0) return null;
  // Bottom to top in STACK order; the 2px gap separates segments and only the top end is rounded.
  return (
    <div className="flex w-3/5 max-w-6 flex-col-reverse gap-0.5 overflow-hidden rounded-t" style={{ height: `${(day.total / top) * 100}%` }}>
      {STACK.filter((s) => day.counts[s.verdict] > 0).map((s) => (
        <span key={s.verdict} className="min-h-px" style={{ background: s.color, flex: `${day.counts[s.verdict]} 1 0` }} />
      ))}
    </div>
  );
}

function Tooltip({ day, alignRight }: { day: DayBucket; alignRight: boolean }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute top-0 z-10 w-36 rounded-md border border-hairline bg-surface p-2.5 text-xs shadow-lg ${alignRight ? "right-full mr-1" : "left-full ml-1"}`}
    >
      <div className="font-medium">{dayLabel(day.day)}</div>
      <ul className="mt-1.5 flex flex-col gap-1">
        {[...STACK].reverse().map((s) => (
          <li key={s.verdict} className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
            <span className="text-ink-muted">{s.label}</span>
            <span className="ml-auto font-semibold">{day.counts[s.verdict]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex justify-between border-t border-hairline pt-1.5">
        <span className="text-ink-muted">Total</span>
        <span className="font-semibold">{day.total}</span>
      </div>
      <div className="mt-1 flex justify-between">
        <span className="text-ink-muted">Block rate</span>
        <span className="font-semibold">{blockRate(day)}</span>
      </div>
    </div>
  );
}
