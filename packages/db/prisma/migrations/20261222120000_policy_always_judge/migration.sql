-- "Judge every prompt" policy switch (phase 5 stage 2). Off by default: the judge stays grey-zone only.
ALTER TABLE "Policy" ADD COLUMN "alwaysJudge" BOOLEAN NOT NULL DEFAULT false;
