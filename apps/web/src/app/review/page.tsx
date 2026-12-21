import Link from "next/link";
import { listAttackCategories, listOpenReviews } from "@sentinelgate/db";
import { PageHeader, ReadOnlyBanner, quietButton } from "@/components/ui";
import { ReviewActions } from "@/components/review/ReviewActions";
import { VerdictBadge } from "@/components/VerdictBadge";
import { timeAgo } from "@/lib/format";
import { pageCount, parseLayerDetails, pickCategory, reviewReason } from "@/lib/logs";
import { isReadOnly, WORKSPACE_ORG_ID } from "@/lib/settings";

const REVIEW_PAGE_SIZE = 10;

export default async function ReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const n = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isInteger(n) && n >= 1 ? n : 1;
  const readOnly = isReadOnly();
  const [{ rows, total }, attackCategories] = await Promise.all([
    listOpenReviews(WORKSPACE_ORG_ID, page, REVIEW_PAGE_SIZE),
    listAttackCategories(),
  ]);
  const pages = pageCount(total, REVIEW_PAGE_SIZE);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Review queue"
        description="Prompts the guardrail let through but wasn't sure about. Teach it: add real attacks as known patterns, or mark harmless ones reviewed."
      />
      {readOnly ? <ReadOnlyBanner /> : null}
      <p className="mt-4 text-sm text-ink-muted">{total === 0 ? "Nothing to review." : `${total} open · likely bypasses first`}</p>

      <ul className="mt-3 flex flex-col gap-3">
        {rows.map((r) => {
          const d = parseLayerDetails(r.layerScores);
          return (
            <li key={r.id} className="rounded-lg border border-hairline bg-surface p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <VerdictBadge verdict={r.verdict} />
                <span className="tabular-nums">{r.riskScore} <span className="text-ink-muted">/ 100</span></span>
                {r.needsReview ? <span className="rounded border border-hairline px-1.5 py-0.5 text-xs font-medium">Likely bypass</span> : null}
                <span className="text-xs text-ink-muted" title={r.createdAt.toISOString()}>{timeAgo(r.createdAt)}</span>
                <Link href={`/logs/${r.id}`} className="ml-auto text-xs text-ink-muted hover:underline">Layer details →</Link>
              </div>
              <p className="mt-2 text-sm break-words">{r.promptPreview ?? "–"}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {reviewReason(r, d)} Rules {d.scores.rules ?? "–"} · Embeddings {d.scores.embedding ?? "–"} · Judge{" "}
                {d.judgeLabel ?? (d.judgeFailure ? "no answer" : "–")}
              </p>
              <div className="mt-3">
                <ReviewActions logId={r.id} hasPreview={!!r.promptPreview} categories={attackCategories} defaultCategory={pickCategory(r.categories, attackCategories)} disabled={readOnly} />
              </div>
            </li>
          );
        })}
      </ul>

      {pages > 1 ? (
        <nav className="mt-3 flex items-center justify-between text-sm" aria-label="Pages">
          <span className="text-ink-muted">Page {page} of {pages}</span>
          <span className="flex gap-2">
            {page > 1 ? <Link className={quietButton} href={`/review?page=${page - 1}`}>Previous</Link> : null}
            {page < pages ? <Link className={quietButton} href={`/review?page=${page + 1}`}>Next</Link> : null}
          </span>
        </nav>
      ) : null}
    </div>
  );
}
