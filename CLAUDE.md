# CLAUDE.md

Short working notes for SentinelGate. Keep this file a summary: update it when something changes, don't log every step.

## What this is

An LLM prompt guardrail: `POST /v1/check` answers allow / flag / redact / block with a 0–100 risk score. Personal portfolio
project with a Guardrail API, a dashboard and a Jailbreak Arena.

## Done so far

- **Database and API**: Postgres + pgvector on Neon, Fastify API, three detection layers (rules, embeddings, AI judge) on Gemini.
- **Dashboard**: overview charts, prompt tester with AI answers, policy and rules, request logs, review queue, Live tester.
- **Jailbreak Arena**: 5 levels, output guard, leaderboard. Winning prompts go to the review queue and can become known attacks.
- **Deployment**: API on Google Cloud Run (`sentinelgate-git`, Singapore), deploys on every push to `main`. The website is ready
  for Vercel. The Neon `production` branch was filled with a copy of dev.

## Next

- Deploy the website on Vercel and test everything from the outside.
- Phase 8: labelled dataset (200–500 attacks), measure accuracy, tune the cut-offs, run tests in GitHub Actions.
- Maybe: landing page, a paid judge model (the free one often times out).

## Owner's decisions

- Build a stage, stop for review, then move on. Commit and push only when asked, on `dev/srk/design`, never on `main`.
- No sign-in, no user analytics, no IP tracking. One API key in the environment, no key management.
- No npm package (phase 7 dropped).
- README describes the project and what people can do with it: no steps, commands or instructions.

## Commands

```bash
pnpm dev                                  # API :4000 (docs at /docs), website :3000
pnpm test | pnpm typecheck | pnpm build
pnpm db:generate                          # after schema changes; then restart the dev servers
pnpm db:migrate -- --create-only --name x # new migration, then pnpm db:deploy (dev and production)
pnpm db:embed                             # embed attack patterns that have no vector yet
```

## Structure

`apps/api` (Fastify) and `apps/web` (Next.js) use `packages/core` (detection, no HTTP or DB), `packages/db` (Prisma, all queries in
`src/repositories`) and `packages/shared` (API contract). `core` never imports `db`. Settings are explained in `.env.example`.

## Rules that must hold

1. The final score is the **highest** layer score, never an average.
2. **Fail closed**: a layer that is down gives a flag-level score; a failed pipeline blocks.
3. The judge returns a label; code computes the score.
4. **Never store or log raw prompts**: only a hash and a redacted 200-character preview.
5. API clients see only the contract, never layer details.
6. Dashboard writes go through `runWrite()` (read-only guard). The Arena is the one exception: it stays playable in public.
7. Arena passwords never reach the browser, saved prompts or the repo.
8. In the API, nothing may run after the response or on a timer: Cloud Run freezes the CPU.

## Good to know

- Production: never run `db:seed` (it resets the rules). Migrations aren't applied automatically.
- Cloud Run: the `Dockerfile` must stay in the repo root. Secrets are in Secret Manager. Keep max instances at 1, because rate limits
  and caches are in memory.
- Vercel: root directory `apps/web`, settings in `apps/web/vercel.json`. Read-only unless `DASHBOARD_READ_ONLY=false`;
  the review queue also needs `REVIEW_READ_ONLY=false`, so the policy page can be open while reviews stay view-only.
- Changing the embedding model means running `pnpm db:embed -- --all` and re-tuning `AI_SIMILARITY_LOW` / `HIGH`.
- `prisma migrate dev` can hang on Neon: use `--create-only`, then `db:deploy`. If Neon gives `ENOTFOUND`, it's the router's DNS.
- Adding ordinary-looking prompts as known attacks causes false positives.
