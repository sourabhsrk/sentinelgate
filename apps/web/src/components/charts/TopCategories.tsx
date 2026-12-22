import Link from "next/link";

/** One measure, so one color. Every value is printed, and each row opens the matching logs (same 7-day range). */
export function TopCategories({ rows }: { rows: { category: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <figure className="rounded-lg border border-hairline bg-surface p-4">
      <figcaption>
        <h2 className="text-sm font-semibold">Top categories</h2>
        <p className="mt-0.5 text-xs text-ink-muted">What was detected, last 7 days. A request can have several.</p>
      </figcaption>
      {rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-ink-muted">Nothing detected in the last 7 days.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.category}>
              <Link href={`/logs?category=${encodeURIComponent(r.category)}`} className="block rounded-md px-1.5 py-1.5 hover:bg-bg">
                <span className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="truncate font-mono">{r.category}</span>
                  <span className="font-semibold">{r.count}</span>
                </span>
                <span aria-hidden className="mt-1 block h-2 rounded-r bg-accent" style={{ width: `${(r.count / max) * 100}%` }} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
