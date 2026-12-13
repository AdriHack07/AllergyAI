#!/usr/bin/env node
// Banned-phrase scanner (AGENTS.md "Banned phrases"). Rules live in config/banned-phrases.json.
//
// Usage:
//   pnpm check:phrases                 scan copy files (i18n, landing content, store copy, docs)
//   pnpm check:phrases --llm a.json    additionally scan LLM report outputs with llm-scope rules
//
// Exit code 1 when any rule matches outside the allowlist.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CONFIG_PATH = join(REPO_ROOT, "config/banned-phrases.json");

/** Globs (repo-relative) of user-facing copy, scanned with `copy`-scope rules. */
export const COPY_GLOBS = [
  "apps/mobile/src/i18n/**/*.json",
  "apps/mobile/src/locales/**/*.json",
  "apps/web/src/**/*.{astro,md,mdx,json}",
  "store/**/*.{md,txt,json}",
  "docs/**/*.md",
  "README.md",
];

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".expo",
  ".astro",
]);

/** Converts a glob with `**`, `*` and `{a,b}` to an anchored RegExp over `/`-separated paths. */
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else {
          re += ".*";
        }
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if (c === "{") {
      const end = glob.indexOf("}", i);
      re +=
        "(?:" +
        glob
          .slice(i + 1, end)
          .split(",")
          .map(escapeRe)
          .join("|") +
        ")";
      i = end;
    } else {
      re += escapeRe(c);
    }
  }
  return new RegExp("^" + re + "$");
}

function escapeRe(s) {
  return s.replace(/[.+^${}()|[\]\\]/g, "\\$&");
}

export function loadConfig(path = CONFIG_PATH) {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(raw.rules))
    throw new Error(`${path}: rules must be an array`);
  return {
    version: raw.version,
    allowlist: (raw.allowlist_paths ?? []).map(globToRegExp),
    rules: raw.rules.map((r) => ({ ...r, regex: new RegExp(r.pattern, "iu") })),
  };
}

/**
 * Returns the rule matches in `text`.
 * @param {string} text
 * @param {{ rules: Array<{id: string, lang: string, scope: string[], regex: RegExp}> }} config
 * @param {{ scope?: "copy" | "llm", lang?: "en" | "de" }} [opts] scope filter; lang limits to one language's rules.
 */
export function findViolations(text, config, opts = {}) {
  const out = [];
  const lines = text.split(/\r?\n/);
  for (const rule of config.rules) {
    if (opts.scope && !rule.scope.includes(opts.scope)) continue;
    if (opts.lang && rule.lang !== opts.lang) continue;
    lines.forEach((line, idx) => {
      const m = rule.regex.exec(line);
      if (m) out.push({ ruleId: rule.id, line: idx + 1, match: m[0] });
    });
  }
  return out;
}

export function isAllowlisted(relPath, config) {
  return config.allowlist.some((re) => re.test(relPath));
}

/** Guesses the language of a copy file from its name (`en.json`, `de.json`, `/de/` path segment). */
export function langForPath(relPath) {
  const name = basename(relPath).toLowerCase();
  if (/^(?:de)(?:[.-]|$)/.test(name) || relPath.split("/").includes("de"))
    return "de";
  if (/^(?:en)(?:[.-]|$)/.test(name) || relPath.split("/").includes("en"))
    return "en";
  return undefined;
}

function walk(dir, root, acc) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, root, acc);
    else acc.push(relative(root, full).split(sep).join("/"));
  }
  return acc;
}

export function listCopyFiles(root = REPO_ROOT, globs = COPY_GLOBS) {
  const res = globs.map(globToRegExp);
  return walk(root, root, []).filter((p) => res.some((re) => re.test(p)));
}

/** Scans repo copy files and optional LLM outputs. Returns a list of violations with file paths. */
export function scan({
  root = REPO_ROOT,
  config = loadConfig(),
  llmFiles = [],
} = {}) {
  const violations = [];
  for (const rel of listCopyFiles(root)) {
    if (isAllowlisted(rel, config)) continue;
    const text = readFileSync(join(root, rel), "utf8");
    const lang = langForPath(rel);
    for (const v of findViolations(text, config, { scope: "copy", lang }))
      violations.push({ file: rel, ...v });
  }
  for (const file of llmFiles) {
    const text = readFileSync(resolve(file), "utf8");
    for (const v of findViolations(text, config, { scope: "llm" }))
      violations.push({ file, ...v });
  }
  return violations;
}

function main(argv) {
  const llmFiles = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--llm") {
      while (argv[i + 1] && !argv[i + 1].startsWith("--"))
        llmFiles.push(argv[++i]);
    }
  }
  const violations = scan({ llmFiles });
  if (violations.length === 0) {
    console.log(
      `check:phrases ok (${listCopyFiles().length} copy files, ${llmFiles.length} LLM outputs)`,
    );
    return 0;
  }
  for (const v of violations)
    console.error(`${v.file}:${v.line} [${v.ruleId}] "${v.match}"`);
  console.error(
    `check:phrases failed: ${violations.length} banned phrase(s). See config/banned-phrases.json.`,
  );
  return 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exit(main(process.argv.slice(2)));
}
