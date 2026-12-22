# Guardrail API for Google Cloud Run. The build needs the whole monorepo (apps/api uses packages/*), so this file
# lives in the repo root. The final image holds only the bundled API. The dashboard deploys to Vercel instead.

FROM node:24-slim AS build
WORKDIR /repo
RUN corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY . .
# Only the API and the workspace packages it uses.
RUN pnpm install --frozen-lockfile --filter "@sentinelgate/api..."
# `prisma generate` never connects, but its config requires the variable to exist.
RUN DIRECT_URL=postgresql://unused:unused@localhost:5432/unused pnpm db:generate
RUN pnpm --filter @sentinelgate/api build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
# The bundle is an ES module and has no other dependencies.
RUN echo '{"type":"module"}' > package.json
COPY --from=build /repo/apps/api/dist ./dist
USER node
# Cloud Run sets PORT (8080). Run node directly so it receives SIGTERM.
CMD ["node", "--enable-source-maps", "dist/main.js"]
