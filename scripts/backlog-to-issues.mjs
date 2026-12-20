#!/usr/bin/env node
// Creates one GitHub issue per `### AAI-NNN Title` heading in BACKLOG.md, labelled with its milestone
// (`milestone:V0..V3|landing|design`). Skips issues whose title already exists. Uses the `gh` CLI (REST only).
//
// Usage: node scripts/backlog-to-issues.mjs [--repo owner/name] [--dry-run]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

/** Maps a `## Milestone ...` heading to its label. */
export function milestoneLabel(heading) {
  const m = /^Milestone\s+(V\d+|Landing|Design)\b/i.exec(heading.trim());
  if (!m?.[1]) return undefined;
  const name = m[1].toLowerCase();
  return name === "landing" || name === "design"
    ? `milestone:${name}`
    : `milestone:${m[1].toUpperCase()}`;
}

/** Parses BACKLOG.md into issues: { number, key, title, milestone, deps, body }. */
export function parseBacklog(markdown) {
  const issues = [];
  let milestone;
  let current;
  for (const line of markdown.split(/\r?\n/)) {
    const h2 = /^##\s+(.*)$/.exec(line);
    const h3 = /^###\s+(AAI-(\d{3}))\s+(.*)$/.exec(line);
    if (h3) {
      current = {
        number: Number(h3[2]),
        key: h3[1],
        title: h3[3].trim(),
        milestone,
        deps: [],
        lines: [],
      };
      issues.push(current);
      continue;
    }
    if (h2 && !line.startsWith("###")) {
      milestone = milestoneLabel(h2[1]) ?? milestone;
      current = undefined;
      continue;
    }
    if (/^---\s*$/.test(line)) {
      current = undefined;
      continue;
    }
    if (current) {
      const deps = /^Deps:\s*(.*)$/.exec(line);
      if (deps?.[1] && !/^none$/i.test(deps[1].trim())) {
        current.deps = [...deps[1].matchAll(/\d{3}/g)].map((d) => Number(d[0]));
      }
      current.lines.push(line);
    }
  }
  return issues.map(({ lines, ...rest }) => ({
    ...rest,
    body: lines.join("\n").trim(),
  }));
}

export function issueTitle(issue) {
  return `${issue.key}: ${issue.title}`;
}

function gh(args, input) {
  return execFileSync("gh", args, {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
  });
}

function existingTitles(repo) {
  const titles = new Set();
  for (let page = 1; ; page++) {
    const out = JSON.parse(
      gh(["api", `repos/${repo}/issues?state=all&per_page=100&page=${page}`]),
    );
    for (const i of out) titles.add(i.title);
    if (out.length < 100) return titles;
  }
}

function main(argv) {
  const dry = argv.includes("--dry-run");
  const repoIdx = argv.indexOf("--repo");
  const repo = repoIdx >= 0 ? argv[repoIdx + 1] : "AdriHack07/AllergyAI";
  const issues = parseBacklog(
    readFileSync(join(REPO_ROOT, "BACKLOG.md"), "utf8"),
  );
  const existing = dry ? new Set() : existingTitles(repo);
  let created = 0;
  for (const issue of issues) {
    const title = issueTitle(issue);
    if (existing.has(title)) continue;
    const body = `${issue.body}\n\n_Source: BACKLOG.md ${issue.key}_`;
    if (dry) {
      console.log(
        `[dry-run] ${title} (${issue.milestone ?? "no milestone"}; deps ${issue.deps.join(", ") || "none"})`,
      );
      continue;
    }
    const payload = JSON.stringify({
      title,
      body,
      labels: issue.milestone ? [issue.milestone] : [],
    });
    gh(
      ["api", `repos/${repo}/issues`, "--input", "-", "--jq", ".number"],
      payload,
    );
    created++;
  }
  console.log(
    `backlog-to-issues: ${issues.length} in BACKLOG, ${created} created${dry ? " (dry run)" : ""}`,
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main(process.argv.slice(2));
