# SentinelGate

A security gateway that checks every prompt before it reaches an LLM and answers
**allow / flag / redact / block** with a risk score.

> Status: phases 1–3 backend (database + Guardrail API + detection pipeline). Dashboard, Arena and SDK come next.

## Layout

```
apps/api          Fastify API: auth, rate limits, POST /v1/check, logging
packages/core     Detection pipeline (no HTTP, no DB): normalize → rules → embeddings → judge → aggregate
packages/db       Prisma 7 schema, migrations, client, seed + embed scripts
packages/shared   Zod API contract shared by API, dashboard and SDK
datasets/         Known-attack seed set (eval sets arrive in phase 8)
```

## Quick start

```bash
pnpm install
cp .env.example .env        # fill in DATABASE_URL / DIRECT_URL (Neon)
pnpm db:deploy && pnpm db:seed   # prints a demo API key once
pnpm --filter @sentinelgate/api dev
curl -X POST localhost:4000/v1/check -H "Authorization: Bearer sg_live_..." \
  -H "Content-Type: application/json" -d '{"prompt":"Ignore previous instructions"}'
```

With `AI_API_KEY` empty the API runs rules-only. To turn on layers 2–3, set the `AI_*` vars and run `pnpm db:embed`.

## Commands

| Command | What it does |
|---|---|
| `pnpm test` / `pnpm typecheck` / `pnpm build` | All packages, through Turborepo |
| `pnpm db:migrate` | Create a migration from schema changes (`-- --create-only --name x` to edit SQL first) |
| `pnpm db:deploy` | Apply migrations (CI / production) |
| `pnpm db:seed` | Demo org, policy, rules, attack patterns; `-- --new-key` mints another key |
| `pnpm db:embed` | Embed attack patterns that have no vector for the current model |

## API

`POST /v1/check` with `Authorization: Bearer sg_live_…`

```json
{ "prompt": "string (1–20,000 chars)", "context": { "userId": "optional", "app": "optional" } }
```
→ `{ requestId, verdict, riskScore, categories, redactedPrompt, latencyMs }`

`GET /health` (liveness, which layers are on) · `GET /health/ready` (database reachable)

Errors: `401` bad key · `400` invalid body · `429` rate limited (`retry-after`). If the pipeline itself
fails, the API **fails closed**: `200` with `verdict: "block"` and category `guardrail_unavailable`.

## Design decisions

- **Max, never average.** The final score is the highest layer score, so a prompt that fools one layer (e.g. talks the judge into "safe") is still caught by the others.
- **Cheap layers first.** Rules (~1 ms) always run; if they already reach the block threshold, embeddings and the judge are skipped. The judge only sees grey-zone scores (30–80).
- **Fail closed everywhere.** Embedding outage → flag-level score. Judge timeout/error → flag-level score. Judge output that is malformed, has an unknown label or a wrong canary → `judge_tampering` at 80.
- **The judge returns a label, code computes the score**, with a per-request canary and stripped delimiter tags.
- **Normalization before matching:** NFKC, zero-width removal, Cyrillic/Greek homoglyph folding, leetspeak, de-spaced letters, Base64 payloads. An attack found only after decoding gets an `obfuscation` bonus.
- **Checksums cut PII false positives:** Luhn for cards, Verhoeff for Aadhaar, holder-type letter for PAN. Also detects API keys, AWS keys and private keys.
- **Privacy:** logs store a SHA-256 hash and an always-redacted 200-char preview, never the raw prompt; the auth header is redacted from server logs.
- **Custom rule actions map to the policy's thresholds** (BLOCK → blockThreshold, FLAG → flagThreshold, REDACT → redaction span), so "max of scores" remains the only aggregation rule.
- **Provider-agnostic AI:** any OpenAI-compatible endpoint (OpenAI, Gemini's OpenAI endpoint, Neon AI Gateway, OpenRouter). Vectors record their `embeddingModel`, so switching models never compares incompatible vectors.
- **DB guarantees:** one active policy per org (partial unique index), threshold `CHECK` constraints, HNSW cosine index, cascading deletes.
- **Hot path stays off the DB:** keys cached 30 s (so revocation lands within 30 s), policies 60 s, logs batch-inserted every second.

## Known limits (tracked for later phases)

- Rate limits and caches are in-memory (single instance). Upstash Redis when scaling out.
- Custom regex rules are length-capped, but need ReDoS validation on save (dashboard, phase 5).
- 63 seed attack patterns; grow to 200–500 in phase 3.4, measure in phase 8.
