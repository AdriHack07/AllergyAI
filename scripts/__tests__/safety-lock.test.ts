import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as lockMod from "../check-safety-lock.mjs";

const api = lockMod as {
  checkLock: (root?: string) => string[];
  readLock: (root?: string) => { files: Record<string, string> };
};
const ROOT = resolve(import.meta.dirname, "../..");
const tmp: string[] = [];
afterEach(() => {
  for (const d of tmp.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("safety lock", () => {
  it("passes on the repo", () => {
    expect(api.checkLock()).toEqual([]);
  });

  it("locks the safety configs and the grinder gate", () => {
    const files = Object.keys(api.readLock().files);
    for (const f of [
      "config/banned-phrases.json",
      "config/red-flags.json",
      "schemas/hypothesis-report.schema.json",
      "fixtures/golden/episodes.json",
      "fixtures/redflags/contract-cases.json",
      "scripts/grind/test.mjs",
      "scripts/__tests__/redflag-contract.test.ts",
      "grind.json",
    ]) {
      expect(files).toContain(f);
    }
  });

  it("fails when a locked file changes", () => {
    const dir = mkdtempSync(join(tmpdir(), "lock-"));
    tmp.push(dir);
    cpSync(join(ROOT, "config"), join(dir, "config"), { recursive: true });
    const lock = api.readLock();
    const only = {
      files: { "config/red-flags.json": lock.files["config/red-flags.json"] },
    };
    writeFileSync(join(dir, "config/safety-lock.json"), JSON.stringify(only));
    expect(api.checkLock(dir)).toEqual([]);
    writeFileSync(join(dir, "config/red-flags.json"), "{}");
    expect(api.checkLock(dir)[0]).toMatch(/changed/);
  });
});
