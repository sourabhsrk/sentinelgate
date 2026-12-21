# CLAUDE.md

Guidance for Claude (and humans) continuing work on SentinelGate. **Read this first, then update
the Progress section at the end of every work session.**

## What this is

SentinelGate is an LLM prompt guardrail: `POST /v1/check` answers **allow / flag / redact / block**
with a 0–100 risk score. It's a portfolio project built from the owner's 9-phase guide
("SentinelGate build guide" PDF, Dec 2026). Parts: Guardrail API (Node), Dashboard (Next.js),
Jailbreak Arena (Next.js), npm SDK.

## How we work

- The owner reviews after each stage: **build a stage → stop → owner reviews → move on.** Don't start the next phase unasked.
- Claude acts as senior architect: makes the technical calls, explains them, and lists what only the owner can do (accounts, secrets, provider choice).
- Work on `dev/srk/design` (or another feature branch), never directly on `main`. Commit only when asked.
- Remote: `git@github.com:sourabhsrk/sentinelgate.git` (SSH works; `gh` CLI is not installed).

## Commands

```bash
pnpm install
pnpm test | pnpm typecheck | pnpm build        # all packages via Turborepo
pnpm --filter @sentinelgate/api dev            # API on :4000, docs at /docs
pnpm --filter @sentinelgate/web dev            # dashboard on :3000
pnpm db:deploy                                 # apply migrations (works with Neon)
pnpm db:migrate -- --create-only --name x      # new migration; then edit SQL; then db:deploy
pnpm db:seed [-- --new-key]                    # demo org/policy/rules/attacks, prints an API key once
pnpm db:embed                                  # embed attack patterns (needs AI_* env)
```

Gotchas:
- `prisma migrate dev` hung against Neon after applying (2026-12-21). Use `--create-only` + `pnpm db:deploy`.
- If Neon hosts fail with `ENOTFOUND`, it's the local router DNS; `/etc/resolver/neon.tech` (nameserver 1.1.1.1) fixes it.
- The API bundle (`tsup`) inlines everything; Swagger UI assets are copied to `dist/static` at build.
- After changing `schema.prisma`, run `pnpm db:generate` (client lives in `packages/db/src/generated`, gitignored).
- Gemini free tier is slow and erratic for the judge (0.5 s to 70 s, occasional `503 high demand`). With the 3 s timeout many grey-zone prompts end as `flag` + `judge_timeout`. That is the fail-closed design working, not a bug.
- From this Mac, every Neon query costs ~150 ms of network (India → Singapore); the pgvector search itself is ~0.5 ms. **Deploy the API in Singapore**, next to the database.

## Deployment decisions (phase 9)

- **API → Google Cloud Run, region `asia-southeast1` (Singapore)**, chosen by the owner 2026-12-22. Same region as Neon (`aws-ap-southeast-1`), so DB round trips are ~1–2 ms.
- **Web app (dashboard + Arena) → Vercel.** Database → Neon `production` branch.
- Cloud Run throttles CPU between requests and scales to zero. Required changes before deploying:
  1. Don't rely on the 1 s background timer in `stores/logSink.ts`: flush request logs right after each response (keep batching only within a request burst), and keep the SIGTERM flush in `main.ts`.
  2. Add `apps/api/Dockerfile` (multi-stage: pnpm install + `pnpm --filter @sentinelgate/api build`, run `node dist/main.js` on `PORT` from Cloud Run). The bundle is self-contained, incl. `dist/static` for `/docs`.
  3. Secrets (`DATABASE_URL`, `AI_API_KEY`) via Secret Manager, not plain env. Run `prisma migrate deploy` in CI before deploying.
  4. In-memory caches and rate limits are per instance; fine at `max-instances` 1–2, Redis if it scales out.
- Owner will need: a Google Cloud project with billing enabled (credit card; the free tier covers this project), and the `gcloud` CLI installed and logged in.

## Environment

Single `.env` at the repo root (gitignored), template in `.env.example`. Loaded by `apps/api/src/env.ts`,
`packages/db/prisma.config.ts` and `packages/db/scripts/env.ts`.

- Neon project `falling-bar-81071762` ("SentinelGate"). Local work uses branch **`dev`** (`br-round-star-bisfehjz`). Branch `production` is empty, reserved for phase 9.
- `DATABASE_URL` = pooled (runtime, via `@prisma/adapter-pg`); `DIRECT_URL` = direct (Prisma CLI).
- `SG_DEMO_KEY` in `.env` = the demo org's API key (dev only).
- `AI_API_KEY` empty → API runs **rules only**. Any OpenAI-compatible provider works (`AI_BASE_URL`, `AI_EMBEDDING_MODEL`, `AI_JUDGE_MODEL`). Embeddings must be 1536-dim (`vector(1536)`).
- **AI provider chosen 2026-12-22: Google Gemini free tier** (key from aistudio.google.com, owner pasted it into `.env`; key format starts `AQ.`). Base URL `https://generativelanguage.googleapis.com/v1beta/openai`, embeddings `gemini-embedding-001` (accepts `dimensions: 1536`, vectors are not unit-normalized, which is fine for cosine), judge `gemini-3.5-flash-lite` (JSON mode works). Free-tier prompts may be used by Google: demo data only; switch to a paid key before real users.
- `AI_SIMILARITY_LOW` / `AI_SIMILARITY_HIGH` (default 0.75 / 0.85) are the layer-2 cut-offs. They're per embedding model: changing the model means re-running `pnpm db:embed -- --all` and re-calibrating.

## Architecture

Layered / ports-and-adapters. Dependencies point inward: `api → core, db, shared`; `core → shared`; `db → shared`. **core never imports db or HTTP code.**

```
packages/shared   Zod API contract (CheckRequest/CheckResponse/ErrorResponse) + PolicyConfig type
packages/core     Detection pipeline, pure: normalize → rules → embedding → judge → max-aggregate
  src/pipeline.ts        runPipeline(prompt, policy, deps, opts) — the one entry point
  src/normalize.ts       NFKC, zero-width, homoglyphs, leetspeak, de-spacing, Base64 variants
  src/rules/             pii.ts (Luhn/Verhoeff/PAN, secrets), injection.ts (weighted phrases), custom.ts (org rules)
  src/layers/            embedding.ts (similarity→score, LRU cache), judge.ts (hardened LLM judge)
  src/providers/         OpenAI-compatible fetch adapters; aiProvidersFromEnv()
  src/types.ts           ports: Embedder, AttackIndex, ChatModel
packages/db       Data layer: Prisma 7 schema/migrations, client, repositories (shared with future dashboard)
  src/repositories/      apiKeys, policies (toPolicyConfig), requestLogs, attacks (pgvector search), dashboard (overview stats)
  src/apiKeys.ts         key generation (sg_live_ + base62) and SHA-256 hashing
apps/web          Next.js 16 dashboard (App Router, React 19, Tailwind 4). NO sign-in (owner's decision 2026-12-22):
  src/lib/settings.ts    one workspace (DASHBOARD_ORG_ID, default demo_org); DASHBOARD_READ_ONLY=true on the public deploy;
                         every server action that writes must call assertWritable() first
  src/lib/presets.ts     preset prompts for the Overview tester; the server action accepts ONLY these ids
  src/app/actions.ts     runPresetCheck: calls the real API (SENTINELGATE_API_URL, default :4000) with SG_DEMO_KEY, server-side
  src/lib/workspace.ts   cached data loaders (call repositories in packages/db, never Prisma queries inline)
  src/app/               pages; root layout is force-dynamic (reads the DB, so nothing prerenders at build)
apps/api          Fastify 5 + fastify-type-provider-zod
  src/main.ts            composition root: wires Prisma repositories + AI providers into buildApp
  src/app.ts             buildApp(deps, opts): compilers, CORS, Swagger (/docs), routes
  src/ports.ts           repository + store interfaces, AppDeps
  src/routes/            thin controllers (check.ts, health.ts) with Zod request/response schemas
  src/plugins/           auth.ts (onRequest API-key hook + rate limits), errorHandler.ts (all error→HTTP mapping)
  src/services/          checkService.ts (the /v1/check use case, fail-closed), rateLimiter.ts
  src/stores/            caching/batching wrappers over repositories: keyStore, policyStore, logSink, ttlCache
  src/mappers/           requestLog.ts: check result → privacy-safe RequestLog row
  src/errors.ts          AppError, BadRequestError, UnauthorizedError, RateLimitedError, NotFoundError
datasets/         attack-patterns.jsonl (63 seed attacks); eval sets come in phase 8
```

### Rules that must hold (design invariants)

1. **Aggregate with max, never an average.** One fooled layer can't approve a prompt.
2. **Fail closed.** Pipeline error → `block` + `guardrail_unavailable`. Embedding error → flag-level score. Judge timeout/error → flag-level score. Bad judge output / wrong canary → `judge_tampering` at 80.
3. **The judge returns a label; code computes the score.** Per-request canary, delimiter tags stripped, temperature 0, JSON mode, 3 s timeout.
4. **Never store or log raw prompts.** RequestLog has SHA-256 + always-redacted 200-char preview. Auth header is redacted from logs.
5. **Clients see only the contract** (`CheckResponse` is enforced by the response serializer). Layer details stay in `RequestLog.layerScores`.
6. Custom rule actions map to policy thresholds (BLOCK→blockThreshold, FLAG→flagThreshold, REDACT→span).
7. Auth runs in `onRequest` (before body parsing/validation): bad key is always 401.
8. Judge only for grey-zone scores (30–80); rules ≥ blockThreshold short-circuit later layers.

### Conventions

- TypeScript strict + `noUncheckedIndexedAccess`, ESM, `.ts` import extensions; workspace packages export TS source.
- Errors: throw an `AppError` subclass; never build error responses in handlers.
- New data access goes in `packages/db/src/repositories`, behind a port in `apps/api/src/ports.ts`.
- Tests: Vitest. Core is unit-tested without I/O; API tests use `app.inject` with fake deps (no DB).
- Keep the `CLAUDE.md` Progress section current.

## Progress

### Done
- **2026-12-21 — Phases 1–4 backend** (commit `04dae27`): monorepo, Prisma schema + migration on Neon `dev`, seed, detection pipeline with hardened judge, Fastify API. Verified with curl against Neon.
- **2026-12-22 — AI layers live on Gemini** (branch `dev/srk/design`, uncommitted with the refactor): embedded 63 attack patterns; verified end to end against Gemini + Neon. Reworded attacks with no rule hits were caught by embeddings (sim 0.78–0.81) and blocked by the judge; benign prompts incl. hard negatives allowed; judge timeouts failed closed to `flag`. Cut-offs made configurable; layer failure reasons now recorded (`layerScores.errors` + a warn log). Calibration on 20 unseen prompts: benign max 0.704, attacks 0.695–0.811 (6/8 attacks ≥ 0.75, 0 benign ≥ 0.75, nothing ≥ 0.85).
- **2026-12-22 — Architecture refactor** (branch `dev/srk/design`): typed errors + central handler, auth as `onRequest` hook, `CheckService`, log mapper, repositories moved to `packages/db` (incl. `toPolicyConfig`), caching stores separated, Zod type provider validates requests **and** responses, OpenAPI + Swagger UI at `/docs`. 65 tests (43 core, 22 api).

- **2026-12-22 — Phase 5 stage 1: dashboard foundation** (`apps/web`, uncommitted): no sign-in, single workspace, read-only flag for the public deploy, overview page (24 h / 7 d volume, blocked+flagged share, latency p50/p95, open reviews, 10 recent requests with verdict badges: icon + label, never color alone). Verified in the browser against Neon. Then, at the owner's request, an interactive "Try the guardrail" panel on Overview: preset prompt buttons (benign / sensitive data / attack) → Submit → verdict card (badge, risk, meaning, categories, redacted prompt, request id); goes through the real API so it appears in Recent requests (page refreshes 1.5 s later, after the log batch flushes). Verified live: email → redact, reworded injection → flag (judge timeout). 73 tests (44 core, 22 api, 7 web).

### Not yet verified
- Cut-offs on a real dataset (only 20 hand-written prompts so far). Phase 8 tunes them on a train split and reports on held-out.
- Judge accuracy at scale (only a handful of live calls).

### Next (in order)
1. Grow `datasets/attack-patterns.jsonl` to 200–500 (check licenses of public sets); re-embed; re-check calibration.
2. Consider a paid judge (e.g. Claude Haiku 5.5 or Gemini paid tier) once the free tier's timeouts matter; the code needs only env changes for any OpenAI-compatible provider.
3. **Phase 5, remaining stages** (owner reviews after each):
   - Stage 2: API keys (create shows the key once, revoke) + policy thresholds + rules CRUD with ReDoS validation on save.
   - Stage 3: request logs (filters, pagination, layer scores detail) + review queue (mark reviewed).
   - Stage 4: verdict-over-time chart; maybe per-layer scores in the tester (would need the log row, since the API contract hides layer details).
4. Phase 6 Arena, phase 7 SDK, phase 8 eval + CI, phase 9 deploy.

### Known limits
- Dashboard has no auth by design: never deploy it publicly without `DASHBOARD_READ_ONLY=true`.
- `User`/`Membership` tables are unused (no sign-in); `ArenaAttempt.ipHash` should be reconsidered in phase 6 given "no user tracking".
- Rate limits and caches are in-memory (single instance) → Upstash Redis when scaling out.
- Custom regex rules are length-capped but not yet ReDoS-validated (do it on save in the dashboard).
- No automated tests against a real DB yet (phase 8 integration tests on a Neon branch).
