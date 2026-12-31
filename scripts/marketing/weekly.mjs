#!/usr/bin/env node
// Weekly marketing routine (docs/marketing/README.md). Picks the next post for the
// season and opens it as a ready-to-paste GitHub issue. Closing the issue means "posted".
//
//   pnpm marketing:next    print the post that is due, change nothing
//   node scripts/marketing/weekly.mjs --open    open the issue (weekly workflow)
//
// Off until the repo variables MARKETING_NAME and MARKETING_LINK are set.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
export const POSTS_DIR = join(REPO_ROOT, "docs/marketing/posts");
/** Daily peak, in grains per m³, from which the forecast counts as "in the air". */
export const POLLEN_THRESHOLD = 10;
const POLLEN_TYPES = ["alder_pollen", "birch_pollen", "grass_pollen"];
const VIENNA = { latitude: "48.21", longitude: "16.37" };
const LABEL = "marketing";

export function parsePost(id, source) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source);
  if (!match) throw new Error(`${id}: front matter missing`);
  const meta = Object.fromEntries(
    match[1].split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
  const section = (lang) => {
    const part = match[2].split(/^## /m).find((s) => s.startsWith(`${lang}\n`));
    if (!part) throw new Error(`${id}: section ${lang} missing`);
    return part.slice(lang.length).trim();
  };
  return { id, ...meta, de: section("DE"), en: section("EN") };
}

export function loadPosts(dir = POSTS_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) =>
      parsePost(f.replace(/\.md$/, ""), readFileSync(join(dir, f), "utf8")),
    );
}

export const issueTitle = (post, year) => `Marketing post ${post.id} (${year})`;

/**
 * The post due on `date` (YYYY-MM-DD), or null. Posts tied to pollen in the air
 * go first; the rest follow in file order. `usedTitles` are existing issue titles.
 */
export function pickPost(posts, date, pollen, usedTitles) {
  const day = date.slice(5);
  const due = posts.filter(
    (p) =>
      day >= p.from &&
      day <= p.until &&
      !usedTitles.includes(issueTitle(p, date.slice(0, 4))) &&
      (!p.pollen || (pollen[p.pollen] ?? 0) >= POLLEN_THRESHOLD),
  );
  return due.find((p) => p.pollen) ?? due[0] ?? null;
}

export function fill(text, { name, link }) {
  return text.replaceAll("{{name}}", name).replaceAll("{{link}}", link);
}

export function issueBody(post, settings, repo) {
  const image = `https://raw.githubusercontent.com/${repo}/main/docs/marketing/images/${post.id}.png`;
  return [
    `![Image for this post](${image})`,
    `1. Save the image ([open it](${image})).\n2. Post it with the German text below. Change any words you like.\n3. Close this issue. The next post comes on Monday.`,
    `### German\n\n\`\`\`text\n${fill(post.de, settings)}\n\`\`\``,
    `### English\n\n\`\`\`text\n${fill(post.en, settings)}\n\`\`\``,
  ].join("\n\n");
}

/** Highest forecast value per pollen type. No data means no pollen post, never a guess. */
export async function fetchPollen(fetcher = fetch) {
  const params = new URLSearchParams({
    ...VIENNA,
    hourly: POLLEN_TYPES.join(","),
    forecast_days: "4",
    timezone: "GMT",
  });
  try {
    const response = await fetcher(
      `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`,
    );
    if (!response.ok) return {};
    const { hourly } = await response.json();
    return Object.fromEntries(
      POLLEN_TYPES.map((type) => [
        type,
        Math.max(0, ...(hourly?.[type] ?? []).filter(Number.isFinite)),
      ]),
    );
  } catch {
    return {};
  }
}

async function github(path, init = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    },
  });
  if (!response.ok) throw new Error(`GitHub ${response.status} on ${path}`);
  return response.json();
}

async function main() {
  const open = process.argv.includes("--open");
  const { name } = JSON.parse(
    readFileSync(
      new URL("../../apps/web/src/site.json", import.meta.url),
      "utf8",
    ),
  );
  const link = process.env.MARKETING_LINK;
  if (open && !link) {
    console.log("Off: set the repo variable MARKETING_LINK.");
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY ?? "AdriHack07/AllergyAI";
  const issues = open
    ? await github(
        `/repos/${repo}/issues?labels=${LABEL}&state=all&per_page=100`,
      )
    : [];
  if (issues.some((issue) => issue.state === "open")) {
    console.log("The last post is still open, so no new one.");
    return;
  }
  const date = new Date().toISOString().slice(0, 10);
  const titles = issues.map((issue) => issue.title);
  const post = pickPost(loadPosts(), date, await fetchPollen(), titles);
  if (!post) {
    console.log("Nothing is due this week.");
    return;
  }
  const settings = { name, link: link ?? "{{link}}" };
  const issue = {
    title: issueTitle(post, date.slice(0, 4)),
    body: issueBody(post, settings, repo),
    labels: [LABEL],
    assignees: [repo.split("/")[0]],
  };
  if (!open) {
    console.log(`${issue.title}\n\n${issue.body}`);
    return;
  }
  const created = await github(`/repos/${repo}/issues`, {
    method: "POST",
    body: JSON.stringify(issue),
  });
  console.log(`Opened ${created.html_url}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
