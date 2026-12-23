import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrCreateActivePolicy, getRequestLog, listAttackCategories } from "@sentinelgate/db";
import { LayerBars } from "@/components/logs/LayerBars";
import { ReviewActions } from "@/components/review/ReviewActions";
import { VerdictBadge } from "@/components/VerdictBadge";
import { formatMs } from "@/lib/format";
import { parseLayerDetails, pickCategory, reviewReason } from "@/lib/logs";
import { isReviewReadOnly, WORKSPACE_ORG_ID } from "@/lib/settings";

export default async function LogDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [log, policy, attackCategories] = await Promise.all([
    getRequestLog(WORKSPACE_ORG_ID, id),
    getOrCreateActivePolicy(WORKSPACE_ORG_ID),
    listAttackCategories(),
  ]);
  if (!log) notFound();
  const d = parseLayerDetails(log.layerScores);
  const reviewable = log.needsReview || log.verdict === "FLAG";

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/logs" className="text-sm text-ink-muted hover:underline">← Request logs</Link>
      <header className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-semibold tracking-tight">Request</h1>
        <VerdictBadge verdict={log.verdict} />
        <span className="text-sm tabular-nums">{log.riskScore} <span className="text-ink-muted">/ 100 risk</span></span>
        <span className="text-sm text-ink-muted">{formatMs(log.latencyMs)} · {log.createdAt.toLocaleString("en-GB", { timeZone: "UTC" })} UTC</span>
      </header>
      <p className="mt-1 font-mono text-xs text-ink-muted">{log.id}</p>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">Prompt preview</h2>
        <p className="mt-0.5 text-xs text-ink-muted">Redacted and cut to 200 characters. The full prompt was never stored (only its SHA-256).</p>
        <p className="mt-2 rounded-lg border border-hairline bg-surface p-3 text-sm break-words whitespace-pre-wrap">{log.promptPreview ?? "–"}</p>
        <p className="mt-2 text-xs text-ink-muted">Categories: {log.categories.join(", ") || "none"}</p>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">Layer scores</h2>
        <div className="mt-2">
          <LayerBars details={d} finalScore={log.riskScore} flagAt={policy.flagThreshold} blockAt={policy.blockThreshold} />
        </div>
        <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
          <dt className="text-ink-muted">Matched rules</dt>
          <dd className="font-mono break-words">{d.matchedRuleIds.join(", ") || "none"}</dd>
          <dt className="text-ink-muted">Closest known attack</dt>
          <dd>{d.topSimilarity === null ? "–" : `similarity ${d.topSimilarity.toFixed(3)}`}</dd>
          <dt className="text-ink-muted">Judge</dt>
          <dd>{d.judgeLabel ? `said “${d.judgeLabel}”` : d.judgeFailure ? `no answer (${d.judgeFailure}), failed closed` : "not asked"}</dd>
        </dl>
      </section>

      {reviewable ? (
        <section className="mt-6 rounded-lg border border-hairline bg-surface p-4">
          <h2 className="text-sm font-semibold">Review</h2>
          {log.reviewedAt ? (
            <p className="mt-1 text-sm text-ink-muted">Reviewed {log.reviewedAt.toLocaleString("en-GB", { timeZone: "UTC" })} UTC.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-muted">{reviewReason(log, d)}</p>
              {isReviewReadOnly() ? null : (
                <div className="mt-3">
                  <ReviewActions logId={log.id} hasPreview={!!log.promptPreview} categories={attackCategories} defaultCategory={pickCategory(log.categories, attackCategories)} />
                </div>
              )}
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}

