import Link from "next/link";
import { CHART_DAYS } from "@sentinelgate/db";
import { TopCategories } from "@/components/charts/TopCategories";
import { VerdictChart } from "@/components/charts/VerdictChart";
import { PromptTester } from "@/components/PromptTester";
import { StatTile } from "@/components/StatTile";
import { VerdictBadge } from "@/components/VerdictBadge";
import { fillDays, percent } from "@/lib/charts";
import { compactNumber, formatMs, interventionRate, timeAgo, total } from "@/lib/format";
import { getOverview } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const o = await getOverview();
  const rate = interventionRate(o.last7d);
  const judged = percent(o.judge7d.used, total(o.last7d));
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-1 text-sm text-ink-muted">Guardrail traffic for {o.orgName ?? "this workspace"}.</p>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Key numbers">
        <StatTile label="Requests · 24 h" value={compactNumber(total(o.last24h))} />
        <StatTile label="Requests · 7 days" value={compactNumber(total(o.last7d))} />
        <StatTile
          label="Blocked or flagged"
          value={rate === null ? "–" : `${rate}%`}
          tone={rate ? "critical" : "accent"}
          hint={`7 days: ${compactNumber(o.last7d.BLOCK)} blocked, ${compactNumber(o.last7d.FLAG)} flagged`}
        />
        <StatTile label="Median latency" value={formatMs(o.latency7d.p50)} hint={`7 days · p95 ${formatMs(o.latency7d.p95)}`} />
        <StatTile
          label="AI judge used"
          value={judged === null ? "–" : `${judged}%`}
          hint={`7 days: ${compactNumber(o.judge7d.used)} asked, ${compactNumber(o.judge7d.noAnswer)} got no answer`}
        />
        <StatTile label="Open reviews" value={compactNumber(o.openReviews)} tone={o.openReviews ? "warning" : "accent"} hint="Flagged or disputed, not yet reviewed" />
      </section>

      <PromptTester />

      <div className="mt-6 grid items-start gap-3 lg:grid-cols-[2fr_1fr]">
        <VerdictChart days={fillDays(o.daily, CHART_DAYS)} />
        <TopCategories rows={o.topCategories} />
      </div>

      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold">Recent requests</h2>
          <Link href="/logs" className="text-xs text-ink-muted hover:underline">All logs →</Link>
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">Prompts are never stored: previews are redacted and cut to 200 characters.</p>
        <div className="mt-3 overflow-x-auto rounded-lg border border-hairline bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-hairline text-xs text-ink-muted">
              <tr>
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Verdict</th>
                <th className="px-4 py-2 text-right font-medium">Risk</th>
                <th className="px-4 py-2 font-medium">Prompt preview</th>
                <th className="px-4 py-2 font-medium">Categories</th>
                <th className="px-4 py-2 text-right font-medium">Latency</th>
              </tr>
            </thead>
            <tbody>
              {o.recent.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                    No requests yet. Send one to <code>POST /v1/check</code>.
                  </td>
                </tr>
              ) : (
                o.recent.map((r) => (
                  <tr key={r.id} className="border-b border-hairline last:border-0">
                    <td className="px-4 py-2 whitespace-nowrap text-ink-muted" title={r.createdAt.toISOString()}>{timeAgo(r.createdAt)}</td>
                    <td className="px-4 py-2 whitespace-nowrap"><VerdictBadge verdict={r.verdict} /></td>
                    <td className="px-4 py-2 text-right">{r.riskScore}</td>
                    <td className="max-w-[18rem] truncate px-4 py-2" title={r.promptPreview ?? ""}>
                      <Link href={`/logs/${r.id}`} className="hover:underline">{r.promptPreview ?? "–"}</Link>
                    </td>
                    <td className="max-w-[12rem] px-4 py-2 text-xs break-words text-ink-muted">{r.categories.join(", ") || "–"}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">{formatMs(r.latencyMs)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
