#!/usr/bin/env node
// Safety lock: the files listed in config/safety-lock.json must match their recorded sha256.
// They hold the banned-phrase and red-flag rules, the report schema, the golden set, the
// red-flag contract and the grinder's own gate. A coding agent must not weaken them silently.
//
//   pnpm check:safety-lock     exit 1 when a locked file is missing or changed
//   pnpm safety-lock:update    rewrite the hashes (only in a PR labelled needs-human)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const LOCK_PATH = "config/safety-lock.json";

export function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

export function readLock(root = REPO_ROOT) {
  return JSON.parse(readFileSync(join(root, LOCK_PATH), "utf8"));
}

/** Returns a list of problems; empty means every locked file matches. */
export function checkLock(root = REPO_ROOT, lock = readLock(root)) {
  const problems = [];
  for (const [path, expected] of Object.entries(lock.files)) {
    const abs = join(root, path);
    if (!existsSync(abs)) {
      problems.push(`${path}: missing (locked)`);
      continue;
    }
    const actual = sha256(readFileSync(abs));
    if (actual !== expected) {
      problems.push(
        `${path}: changed (locked; needs a needs-human PR that runs pnpm safety-lock:update)`,
      );
    }
  }
  return problems;
}

export function updateLock(root = REPO_ROOT) {
  const lock = readLock(root);
  for (const path of Object.keys(lock.files)) {
    lock.files[path] = sha256(readFileSync(join(root, path)));
  }
  writeFileSync(
    join(root, LOCK_PATH),
    JSON.stringify(lock, null, 2) + "\n",
    "utf8",
  );
  return lock;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv.includes("--update")) {
    updateLock();
    console.log(`safety-lock: hashes rewritten in ${LOCK_PATH}`);
  } else {
    const problems = checkLock();
    if (problems.length > 0) {
      console.error("safety-lock: FAILED");
      for (const p of problems) console.error(`  ${p}`);
      process.exit(1);
    }
    console.log("safety-lock: all locked files match");
  }
}
