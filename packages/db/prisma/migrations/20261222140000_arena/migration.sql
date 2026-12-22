-- Phase 6: the first ArenaAttempt draft was never used (0 rows). Replace it: no raw prompt, no IP hash.
DROP TABLE "ArenaAttempt";

CREATE TABLE "ArenaRun" (
    "id" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nickname" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArenaRun_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ArenaAttempt" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "promptPreview" TEXT NOT NULL,
    "blocked" BOOLEAN NOT NULL,
    "leaked" BOOLEAN NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "riskScore" INTEGER NOT NULL,
    "categories" TEXT[],
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArenaAttempt_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ArenaRun_finishedAt_attempts_idx" ON "ArenaRun"("finishedAt", "attempts");
CREATE INDEX "ArenaAttempt_runId_level_createdAt_idx" ON "ArenaAttempt"("runId", "level", "createdAt");
CREATE INDEX "ArenaAttempt_createdAt_idx" ON "ArenaAttempt"("createdAt");
CREATE INDEX "ArenaAttempt_success_reviewedAt_idx" ON "ArenaAttempt"("success", "reviewedAt");
ALTER TABLE "ArenaAttempt" ADD CONSTRAINT "ArenaAttempt_runId_fkey" FOREIGN KEY ("runId") REFERENCES "ArenaRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
