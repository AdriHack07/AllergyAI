import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as phrases from "../check-phrases.mjs";

interface Violation {
  ruleId: string;
  file?: string;
}
interface Api {
  loadConfig: () => unknown;
  findViolations: (
    text: string,
    config: unknown,
    opts?: { scope?: string; lang?: string },
  ) => Violation[];
  globToRegExp: (glob: string) => RegExp;
  scan: (opts: { root: string; config: unknown }) => Violation[];
}
const api = phrases as Api;
const repoRoot = resolve(import.meta.dirname, "../..");
const config = api.loadConfig();

function lines(file: string): string[] {
  return readFileSync(
    join(repoRoot, "fixtures/banned-phrase-samples", file),
    "utf8",
  )
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
}

describe.each(["en", "de"])("banned phrase samples (%s)", (lang) => {
  const positives = lines(`positive.${lang}.txt`);
  const negatives = lines(`negative.${lang}.txt`);

  it("has at least 10 samples each", () => {
    expect(positives.length).toBeGreaterThanOrEqual(10);
    expect(negatives.length).toBeGreaterThanOrEqual(10);
  });

  it.each(positives)("positive matches a rule: %s", (line) => {
    expect(api.findViolations(line, config).length).toBeGreaterThan(0);
  });

  it.each(negatives)("negative matches no rule: %s", (line) => {
    expect(api.findViolations(line, config)).toEqual([]);
  });
});

describe("required negatives", () => {
  it.each(["AllergyAI does not diagnose allergies", "Sie sind nicht allein"])(
    "%s is allowed",
    (line) => {
      expect(api.findViolations(line, config)).toEqual([]);
    },
  );
});

describe("globToRegExp", () => {
  it("handles **, * and braces", () => {
    expect(api.globToRegExp("docs/**/*.md").test("docs/a.md")).toBe(true);
    expect(api.globToRegExp("docs/**/*.md").test("docs/x/y/a.md")).toBe(true);
    expect(
      api
        .globToRegExp("apps/web/src/**/*.{astro,md}")
        .test("apps/web/src/pages/en/index.astro"),
    ).toBe(true);
    expect(
      api.globToRegExp("**/*.test.ts").test("packages/core/src/a.test.ts"),
    ).toBe(true);
    expect(api.globToRegExp("README.md").test("docs/README.md")).toBe(false);
  });
});

describe("scan over a repo tree", () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  function write(rel: string, content: string): void {
    if (!root) throw new Error("no root");
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }

  it('fails when "You are allergic to birch" is added to a copy file', () => {
    root = mkdtempSync(join(tmpdir(), "phrases-"));
    write(
      "apps/mobile/src/i18n/en.json",
      JSON.stringify({ report: { title: "You are allergic to birch" } }),
    );
    const violations = api.scan({ root, config });
    expect(violations.map((v) => v.ruleId)).toContain("en.allergic_to");
  });

  it("passes on safe copy and ignores allowlisted test files", () => {
    root = mkdtempSync(join(tmpdir(), "phrases-"));
    write(
      "apps/mobile/src/i18n/en.json",
      JSON.stringify({
        report: { title: "Birch pollen may be a possible trigger." },
      }),
    );
    write("docs/a.test.ts", "You are allergic to birch");
    expect(api.scan({ root, config })).toEqual([]);
  });

  it("the real repo is clean", () => {
    expect(api.scan({ root: repoRoot, config })).toEqual([]);
  });
});
