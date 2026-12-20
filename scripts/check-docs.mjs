#!/usr/bin/env node
// Required-docs check. Each entry names a doc that must exist and the headings it must contain.
// AAI-009 adds the privacy threat model and data lifecycle docs; later issues append here.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** @type {Array<{ path: string, headings: string[] }>} */
export const REQUIRED_DOCS = [
  {
    path: "AGENTS.md",
    headings: [
      "Workflow rules (non-negotiable)",
      "Safety and science rules (the product's core)",
    ],
  },
  { path: "DECISIONS.md", headings: ["What only Adrien supplies"] },
  {
    path: "docs/privacy/threat-model.md",
    headings: ["Assets", "Threats", "Mitigations"],
  },
  {
    path: "docs/privacy/data-lifecycle.md",
    headings: ["Data items", "Retention", "Deletion", "Processors"],
  },
  {
    path: "docs/V0-REPORT.md",
    headings: [
      "Mobile stack",
      "Provider",
      "LLM structured output",
      "Privacy",
      "Open risks",
    ],
  },
  {
    path: "docs/KNOWN-LIMITATIONS.md",
    headings: [
      "Not a diagnosis",
      "Correlation is not causation",
      "Sample size and confidence",
      "Pollen data: Europe only and seasonal",
      "Coarse location",
      "The AI model can be wrong",
      "No clinical validation",
    ],
  },
  {
    path: "docs/grinder/CHECKS.md",
    headings: ["End state (scope)", "Checks", "Never", "Quality guidance"],
  },
  {
    path: "docs/grinder/GRINDER-SPEC.md",
    headings: [
      "1. Repo bridge",
      "2. Scope-led first build (Adrien's requested change)",
      "3. Per-check regression guard",
      "4. Acceptance cases",
    ],
  },
];

/** Returns missing headings (any level) for a markdown string. */
export function missingHeadings(markdown, headings) {
  const present = new Set(
    markdown
      .split(/\r?\n/)
      .map((l) => /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(l)?.[1])
      .filter(Boolean),
  );
  return headings.filter(
    (h) =>
      ![...present].some(
        (p) => p === h || p.startsWith(`${h} `) || p.endsWith(` ${h}`),
      ),
  );
}

export function checkDocs(root = REPO_ROOT, required = REQUIRED_DOCS) {
  const problems = [];
  for (const { path, headings } of required) {
    const full = join(root, path);
    if (!existsSync(full)) {
      problems.push(`${path}: missing`);
      continue;
    }
    for (const h of missingHeadings(readFileSync(full, "utf8"), headings))
      problems.push(`${path}: heading "${h}" missing`);
  }
  return problems;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const problems = checkDocs();
  for (const p of problems) console.error(p);
  if (problems.length) {
    console.error(`check:docs failed: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(`check:docs ok (${REQUIRED_DOCS.length} docs)`);
}
