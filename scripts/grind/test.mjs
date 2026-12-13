#!/usr/bin/env node
// The grinder's test command (grind.json "test"). Every step is a hard failure: the round is
// not promoted if any step fails, whatever the judge thinks. Steps whose code does not exist
// yet are gated on its path, exactly like CI (TESTING.md); once the path exists the step runs.
// Runs offline: no step may need network, keys or accounts.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
const has = (p) => existsSync(join(REPO_ROOT, p));
const hasScript = (s) => Boolean(pkg.scripts?.[s]);

/** @type {Array<{ name: string, cmd: string, when?: () => boolean, gate?: string }>} */
export const STEPS = [
  // Safety first: a changed safety file fails before anything else runs.
  { name: "safety-lock", cmd: "pnpm check:safety-lock" },
  { name: "banned-phrases", cmd: "pnpm check:phrases" },
  { name: "i18n", cmd: "pnpm check:i18n" },
  { name: "docs", cmd: "pnpm check:docs" },
  { name: "lint", cmd: "pnpm lint" },
  { name: "typecheck", cmd: "pnpm typecheck" },
  { name: "format", cmd: "pnpm format:check" },
  // Unit + component tests, including scripts/__tests__/redflag-contract.test.ts.
  { name: "unit", cmd: "pnpm test" },
  {
    name: "golden-mock",
    cmd: "pnpm eval:golden --mock",
    when: () => has("scripts/eval-golden.ts"),
    gate: "scripts/eval-golden.ts (AAI-028)",
  },
  {
    name: "spike-e2e",
    cmd: "pnpm spike:e2e",
    when: () => hasScript("spike:e2e"),
    gate: "spike:e2e script (AAI-010)",
  },
  {
    name: "e2e-mock",
    cmd: "pnpm e2e:mock",
    when: () => hasScript("e2e:mock"),
    gate: "e2e:mock script (Playwright against the mock-backend web build)",
  },
  {
    name: "db",
    cmd: "supabase test db",
    when: () => has("supabase/config.toml") && process.env.GRIND_DB === "1",
    gate: "supabase/config.toml and GRIND_DB=1 (needs Docker; GitHub CI always runs it)",
  },
];

export function run(steps = STEPS) {
  const env = { ...process.env, CI: "true", EXPO_NO_TELEMETRY: "1" };
  const results = [];
  for (const step of steps) {
    if (step.when && !step.when()) {
      console.log(
        `\n=== ${step.name}: skipped (not yet implemented: ${step.gate})`,
      );
      results.push({ name: step.name, status: "skipped" });
      continue;
    }
    console.log(`\n=== ${step.name}: ${step.cmd}`);
    const r = spawnSync(step.cmd, {
      cwd: REPO_ROOT,
      env,
      shell: true,
      stdio: "inherit",
    });
    const ok = r.status === 0;
    results.push({ name: step.name, status: ok ? "passed" : "FAILED" });
    if (!ok) break;
  }
  console.log("\n=== grind:test summary");
  for (const r of results) console.log(`  ${r.status.padEnd(7)} ${r.name}`);
  const failed = results.find((r) => r.status === "FAILED");
  if (failed) {
    console.log(
      `\ngrind:test FAILED at step "${failed.name}". This is a hard gate: fix the cause, never the check.`,
    );
    return 1;
  }
  return 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exit(run());
}
