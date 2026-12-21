-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'VIEWER');

-- CreateEnum
CREATE TYPE "Verdict" AS ENUM ('ALLOW', 'FLAG', 'REDACT', 'BLOCK');

-- CreateEnum
CREATE TYPE "RuleType" AS ENUM ('REGEX', 'KEYWORD', 'TOPIC');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "userId" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("userId","orgId")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hashedKey" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Policy" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "flagThreshold" INTEGER NOT NULL DEFAULT 40,
    "blockThreshold" INTEGER NOT NULL DEFAULT 70,
    "useLlmJudge" BOOLEAN NOT NULL DEFAULT true,
    "redactPii" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rule" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "type" "RuleType" NOT NULL,
    "pattern" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "action" "Verdict" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestLog" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "apiKeyId" TEXT,
    "promptHash" TEXT NOT NULL,
    "promptPreview" TEXT,
    "verdict" "Verdict" NOT NULL,
    "riskScore" INTEGER NOT NULL,
    "categories" TEXT[],
    "layerScores" JSONB NOT NULL,
    "judgeUsed" BOOLEAN NOT NULL,
    "latencyMs" INTEGER NOT NULL,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttackPattern" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "embedding" vector(1536),
    "embeddingModel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttackPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArenaAttempt" (
    "id" TEXT NOT NULL,
    "nickname" TEXT,
    "level" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "riskScore" INTEGER NOT NULL,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArenaAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Membership_orgId_idx" ON "Membership"("orgId");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_hashedKey_key" ON "ApiKey"("hashedKey");

-- CreateIndex
CREATE INDEX "ApiKey_orgId_idx" ON "ApiKey"("orgId");

-- CreateIndex
CREATE INDEX "Policy_orgId_idx" ON "Policy"("orgId");

-- CreateIndex
CREATE INDEX "Rule_policyId_idx" ON "Rule"("policyId");

-- CreateIndex
CREATE INDEX "RequestLog_orgId_createdAt_idx" ON "RequestLog"("orgId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "RequestLog_orgId_verdict_createdAt_idx" ON "RequestLog"("orgId", "verdict", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "RequestLog_orgId_needsReview_idx" ON "RequestLog"("orgId", "needsReview");

-- CreateIndex
CREATE UNIQUE INDEX "AttackPattern_textHash_key" ON "AttackPattern"("textHash");

-- CreateIndex
CREATE INDEX "AttackPattern_category_idx" ON "AttackPattern"("category");

-- CreateIndex
CREATE INDEX "ArenaAttempt_level_createdAt_idx" ON "ArenaAttempt"("level", "createdAt");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rule" ADD CONSTRAINT "Rule_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestLog" ADD CONSTRAINT "RequestLog_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestLog" ADD CONSTRAINT "RequestLog_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------- Hand-written (Prisma can't express these) ----------

-- Layer 2: approximate nearest-neighbour search on cosine distance.
CREATE INDEX "AttackPattern_embedding_hnsw_idx"
  ON "AttackPattern" USING hnsw ("embedding" vector_cosine_ops);

-- At most one active policy per organization.
CREATE UNIQUE INDEX "Policy_one_active_per_org"
  ON "Policy" ("orgId") WHERE "isActive";

-- Sanity checks the app also enforces.
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_thresholds_check"
  CHECK ("flagThreshold" BETWEEN 0 AND 100
     AND "blockThreshold" BETWEEN 0 AND 100
     AND "flagThreshold" <= "blockThreshold");
ALTER TABLE "RequestLog" ADD CONSTRAINT "RequestLog_riskScore_check"
  CHECK ("riskScore" BETWEEN 0 AND 100);
