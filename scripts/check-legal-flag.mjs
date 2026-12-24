#!/usr/bin/env node
// AAI-042: the legal pages may only be published by a pull request that carries the
// `legal-approved` label (set by Adrien after legal review) and has every operator detail.
//   node scripts/check-legal-flag.mjs            reads PR_LABELS (comma-separated) from the env
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LEGAL_TS = fileURLToPath(
  new URL("../apps/web/src/legal.ts", import.meta.url),
);

const OPERATOR = fileURLToPath(
  new URL("../apps/web/src/operator.json", import.meta.url),
);

/** Returns the LEGAL_APPROVED value written in apps/web/src/legal.ts. */
export function readApprovedFlag(source) {
  const m =
    /export const LEGAL_APPROVED(?:: boolean)?\s*=\s*(true|false)\s*;/.exec(
      source,
    );
  if (!m) throw new Error("LEGAL_APPROVED not found in apps/web/src/legal.ts");
  return m[1] === "true";
}

/** Problem text, or null when the flag is allowed. */
export function legalFlagProblem(approved, labels, operator) {
  if (!approved) return null;
  const missing = Object.keys(operator).filter((k) => operator[k] === null);
  if (missing.length > 0)
    return `LEGAL_APPROVED is true, but operator.json still misses ${missing.join(", ")}`;
  return labels.includes("legal-approved")
    ? null
    : "LEGAL_APPROVED is true, but this pull request has no `legal-approved` label";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const labels = (process.env.PR_LABELS ?? "")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);
  const problem = legalFlagProblem(
    readApprovedFlag(readFileSync(LEGAL_TS, "utf8")),
    labels,
    JSON.parse(readFileSync(OPERATOR, "utf8")),
  );
  if (problem) {
    process.stderr.write(`check:legal-flag failed: ${problem}\n`);
    process.exit(1);
  }
  process.stdout.write("check:legal-flag ok\n");
}
