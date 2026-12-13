#!/usr/bin/env node
// i18n completeness check (CLAUDE.md: "Both locales must have every key").
// Finds every directory containing en.json and/or de.json under apps/ and packages/, and asserts that
// both files exist, share exactly the same flattened key set, and contain no empty strings.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const LOCALES = ["en", "de"];
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".expo",
  ".astro",
]);

/** Flattens nested objects to dotted keys. Arrays are not allowed in locale files. */
export function flatten(obj, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v))
      flatten(v, key, out);
    else out.set(key, v);
  }
  return out;
}

/** Compares locale objects. Returns a list of human-readable problems. */
export function compareLocales(byLocale) {
  const problems = [];
  const flat = Object.fromEntries(
    Object.entries(byLocale).map(([l, o]) => [l, flatten(o)]),
  );
  for (const a of LOCALES) {
    for (const b of LOCALES) {
      if (a === b) continue;
      for (const key of flat[a]?.keys() ?? [])
        if (!flat[b]?.has(key))
          problems.push(`key "${key}" in ${a} missing in ${b}`);
    }
    for (const [key, value] of flat[a] ?? []) {
      if (typeof value !== "string")
        problems.push(`${a}: "${key}" must be a string`);
      else if (value.trim() === "") problems.push(`${a}: "${key}" is empty`);
    }
  }
  return problems;
}

export function findLocaleDirs(root = REPO_ROOT) {
  const dirs = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP_DIRS.has(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (LOCALES.some((l) => name === `${l}.json`) && !dirs.includes(dir))
        dirs.push(dir);
    }
  };
  for (const top of ["apps", "packages"])
    if (existsSync(join(root, top))) walk(join(root, top));
  return dirs;
}

export function checkDir(dir) {
  const byLocale = {};
  const problems = [];
  for (const l of LOCALES) {
    const file = join(dir, `${l}.json`);
    if (!existsSync(file)) {
      problems.push(`missing ${l}.json`);
      byLocale[l] = {};
      continue;
    }
    try {
      byLocale[l] = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      problems.push(`${l}.json is not valid JSON: ${e.message}`);
      byLocale[l] = {};
    }
  }
  return problems.concat(compareLocales(byLocale));
}

function main() {
  const dirs = findLocaleDirs();
  let failed = 0;
  for (const dir of dirs) {
    const rel = relative(REPO_ROOT, dir).split(sep).join("/");
    for (const p of checkDir(dir)) {
      console.error(`${rel}: ${p}`);
      failed++;
    }
  }
  if (failed) {
    console.error(`check:i18n failed: ${failed} problem(s)`);
    return 1;
  }
  console.log(`check:i18n ok (${dirs.length} locale dir(s))`);
  return 0;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  process.exit(main());
