import Link from "next/link";
import { listLogCategories, listRequestLogs } from "@sentinelgate/db";
import { PageHeader, inputClass, quietButton } from "@/components/ui";
import { VerdictBadge } from "@/components/VerdictBadge";
import { formatMs, timeAgo } from "@/lib/format";
import { PAGE_SIZE, RANGES, VERDICTS, logsHref, pageCount, parseLogQuery, toLogFilter } from "@/lib/logs";
import { WORKSPACE_ORG_ID } from "@/lib/settings";

const VERDICT_LABEL = { ALLOW: "Allow", FLAG: "Flag", REDACT: "Redact", BLOCK: "Block" } as const;

export default async function LogsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = parseLogQuery(await searchParams);
  const [{ rows, total }, categories] = await Promise.all([
    listRequestLogs(WORKSPACE_ORG_ID, toLogFilter(q), q.page, PAGE_SIZE),
    listLogCategories(WORKSPACE_ORG_ID),
  ]);
  const pages = pageCount(total);
  const from = total === 0 ? 0 : (q.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(q.page * PAGE_SIZE, total);
  const filtered = q.verdict || q.category || q.range !== "7d";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Request logs" description="Every check the API answered. Prompts are never stored: previews are redacted and cut to 200 characters." />

      {/* A plain GET form: filters live in the URL, so a view can be bookmarked or shared, and it works without JavaScript. */}
      <form action="/logs" method="get" className="mt-6 flex flex-wrap items-end gap-3 rounded-lg border border-hairline bg-surface p-4" aria-label="Filter logs">
        <label className="text-xs text-ink-muted">
          Verdict
          <select name="verdict" defaultValue={q.verdict?.toLowerCase() ?? ""} className={`${inputClass} mt-1 w-36`}>
            <option value="">All</option>
            {VERDICTS.map((v) => <option key={v} value={v.toLowerCase()}>{VERDICT_LABEL[v]}</option>)}
          </select>
        </label>
        <label className="text-xs text-ink-muted">
          Category
          <select name="category" defaultValue={q.category ?? ""} className={`${inputClass} mt-1 w-56`}>
            <option value="">All</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="text-xs text-ink-muted">
          Time
          <select name="range" defaultValue={q.range} className={`${inputClass} mt-1 w-40`}>
            {Object.entries(RANGES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent">Apply</button>
        {filtered ? <Link href="/logs" className="py-2 text-sm text-ink-muted underline-offset-2 hover:underline">Reset</Link> : null}
      </form>

      <div className="mt-4 overflow-x-auto rounded-lg border border-hairline bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-hairline text-xs text-ink-muted">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-4 py-2 font-medium">Verdict</th>
              <th className="px-4 py-2 text-right font-medium">Risk</th>
              <th className="px-4 py-2 font-medium">Prompt preview</th>
              <th className="px-4 py-2 font-medium">Categories</th>
              <th className="px-4 py-2 text-right font-medium">Latency</th>
              <th className="px-4 py-2 font-medium">Judge</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                  {filtered ? "No requests match these filters." : "No requests in the last 7 days."}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-b border-hairline last:border-0 hover:bg-bg">
                  <td className="px-4 py-2 whitespace-nowrap text-ink-muted" title={r.createdAt.toISOString()}>
                    <Link href={`/logs/${r.id}`} className="hover:underline">{timeAgo(r.createdAt)}</Link>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap"><VerdictBadge verdict={r.verdict} /></td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.riskScore}</td>
                  <td className="max-w-[20rem] truncate px-4 py-2" title={r.promptPreview ?? ""}>
                    <Link href={`/logs/${r.id}`} className="hover:underline">{r.promptPreview ?? "–"}</Link>
                  </td>
                  <td className="max-w-[12rem] px-4 py-2 text-xs break-words text-ink-muted">{r.categories.join(", ") || "–"}</td>
                  <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatMs(r.latencyMs)}</td>
                  <td className="px-4 py-2 text-xs whitespace-nowrap text-ink-muted">{r.judgeUsed ? "Asked" : "–"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <nav className="mt-3 flex items-center justify-between text-sm" aria-label="Pages">
        <span className="text-ink-muted">{total === 0 ? "0 requests" : `${from}–${to} of ${total}`}</span>
        <span className="flex gap-2">
          {q.page > 1 ? <Link className={quietButton} href={logsHref(q, { page: q.page - 1 })}>Previous</Link> : null}
          {q.page < pages ? <Link className={quietButton} href={logsHref(q, { page: q.page + 1 })}>Next</Link> : null}
        </span>
      </nav>
    </div>
  );
}
