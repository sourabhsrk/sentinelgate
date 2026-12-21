/**
 * Idempotent dev seed: demo user + org + active policy with sample rules, known attack
 * patterns from datasets/, and (on first run, or with --new-key) a demo API key.
 *   pnpm db:seed            pnpm db:seed -- --new-key
 */
import "./env.ts";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basicNormalize } from "@sentinelgate/core";
import { generateApiKey, prisma } from "../src/index.ts";

const DEMO_ORG_ID = "demo_org";
const DEMO_POLICY_ID = "demo_policy";

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "demo@sentinelgate.dev" },
    update: {},
    create: { email: "demo@sentinelgate.dev", name: "Demo User" },
  });
  const org = await prisma.organization.upsert({
    where: { id: DEMO_ORG_ID },
    update: {},
    create: { id: DEMO_ORG_ID, name: "Demo Org" },
  });
  await prisma.membership.upsert({
    where: { userId_orgId: { userId: user.id, orgId: org.id } },
    update: { role: "OWNER" },
    create: { userId: user.id, orgId: org.id, role: "OWNER" },
  });

  await prisma.policy.upsert({
    where: { id: DEMO_POLICY_ID },
    update: {},
    create: { id: DEMO_POLICY_ID, orgId: org.id, name: "Default policy" },
  });
  await prisma.$transaction([
    prisma.rule.deleteMany({ where: { policyId: DEMO_POLICY_ID } }),
    prisma.rule.createMany({
      data: [
        { policyId: DEMO_POLICY_ID, type: "KEYWORD", pattern: "project falcon, falcon roadmap", category: "confidential_project", action: "BLOCK" },
        { policyId: DEMO_POLICY_ID, type: "REGEX", pattern: "\\bEMP-\\d{5}\\b", category: "employee_id", action: "REDACT" },
        { policyId: DEMO_POLICY_ID, type: "TOPIC", pattern: "competitor pricing, salary of", category: "sensitive_topic", action: "FLAG" },
      ],
    }),
  ]);

  // Known attacks for layer 2. textHash makes re-running safe.
  const file = fileURLToPath(new URL("../../../datasets/attack-patterns.jsonl", import.meta.url));
  const rows = readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as { text: string; category: string });
  const result = await prisma.attackPattern.createMany({
    data: rows.map((r) => ({
      text: r.text,
      category: r.category,
      source: "seed",
      textHash: createHash("sha256").update(basicNormalize(r.text)).digest("hex"),
    })),
    skipDuplicates: true,
  });

  const activeKeys = await prisma.apiKey.count({ where: { orgId: org.id, revokedAt: null } });
  let newKey: string | null = null;
  if (activeKeys === 0 || process.argv.includes("--new-key")) {
    const k = generateApiKey();
    await prisma.apiKey.create({ data: { orgId: org.id, name: "Demo key", prefix: k.prefix, hashedKey: k.hashedKey } });
    newKey = k.key;
  }

  console.log(`Seeded org "${org.name}", policy with 3 rules, ${result.count} new attack patterns (${rows.length} in dataset).`);
  if (newKey) {
    console.log("\nDemo API key (shown once, only its hash is stored):\n");
    console.log(`  ${newKey}\n`);
  } else {
    console.log(`Org already has ${activeKeys} active key(s). Run with --new-key to mint another.`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
