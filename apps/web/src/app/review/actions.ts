"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { aiProvidersFromEnv, basicNormalize } from "@sentinelgate/core";
import { getRequestLog, markLogReviewed, promoteLogToAttack, setAttackEmbedding } from "@sentinelgate/db";
import type { FormState } from "@/lib/forms";
import { patternTextFromPreview } from "@/lib/logs";
import { runWrite } from "@/lib/safeAction";
import { WORKSPACE_ORG_ID } from "@/lib/settings";

const Id = z.string().min(1).max(100);
const Category = z.string().regex(/^[a-z][a-z0-9_]{1,39}$/, "Pick a category.");

// No revalidatePath here on purpose: it would re-render the page and remove the card before the user reads the
// result (e.g. "embedding failed"). Every dashboard page is dynamic, so other pages show fresh data on the next visit.

export async function markReviewedAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("mark reviewed", async (): Promise<FormState> => {
    const id = Id.safeParse(form.get("id"));
    if (!id.success) return { status: "error", message: "Unknown request." };
    const ok = await markLogReviewed(WORKSPACE_ORG_ID, id.data);
    return ok ? { status: "ok", message: "Marked reviewed." } : { status: "error", message: "Already reviewed or not found." };
  });
}

/**
 * Learning loop: the reviewed prompt becomes a known attack, so layer 2 (embeddings) catches similar
 * prompts on the next request. Only the redacted preview exists (raw prompts are never stored), so that's what's saved.
 */
export async function addAsAttackAction(_prev: FormState, form: FormData): Promise<FormState> {
  return runWrite("add attack pattern", async (): Promise<FormState> => {
    const id = Id.safeParse(form.get("id"));
    const category = Category.safeParse(form.get("category"));
    if (!id.success) return { status: "error", message: "Unknown request." };
    if (!category.success) return { status: "error", fieldErrors: { category: "Pick a category." } };

    const log = await getRequestLog(WORKSPACE_ORG_ID, id.data);
    if (!log) return { status: "error", message: "Request not found." };
    const text = patternTextFromPreview(log.promptPreview);
    if (!text) return { status: "error", message: "This request has no usable preview to learn from." };

    const normalized = basicNormalize(text);
    const textHash = createHash("sha256").update(normalized).digest("hex");
    const result = await promoteLogToAttack(WORKSPACE_ORG_ID, id.data, { text, textHash, category: category.data });
    if (result.status === "not_found") return { status: "error", message: "Request not found." };
    if (result.status === "duplicate") return { status: "ok", message: "Already a known attack. Marked reviewed." };

    const { embedder } = aiProvidersFromEnv();
    if (!embedder) return { status: "ok", message: "Added as an attack (no AI key set, so it isn't embedded yet: run pnpm db:embed later)." };
    try {
      const vec = await embedder.embed(normalized, AbortSignal.timeout(15_000));
      await setAttackEmbedding(result.attackId, vec, embedder.model);
      return { status: "ok", message: "Added as a known attack. Similar prompts now score high on the embedding layer." };
    } catch (e) {
      console.error("[dashboard] embedding the new attack failed:", e);
      return { status: "ok", message: "Added as an attack, but embedding failed (AI provider busy). Run pnpm db:embed to finish it." };
    }
  });
}
