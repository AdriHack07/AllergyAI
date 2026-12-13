import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as i18n from "../check-i18n.mjs";

const api = i18n as {
  compareLocales: (byLocale: Record<string, unknown>) => string[];
  checkDir: (dir: string) => string[];
};

describe("compareLocales", () => {
  it("accepts matching nested keys", () => {
    expect(
      api.compareLocales({ en: { a: { b: "Hi" } }, de: { a: { b: "Hallo" } } }),
    ).toEqual([]);
  });

  it("reports keys missing in either direction", () => {
    const problems = api.compareLocales({
      en: { a: "x", b: "y" },
      de: { a: "x", c: "z" },
    });
    expect(problems).toContain('key "b" in en missing in de');
    expect(problems).toContain('key "c" in de missing in en');
  });

  it("reports empty strings and non-strings", () => {
    const problems = api.compareLocales({
      en: { a: " ", n: 1 },
      de: { a: "x", n: "1" },
    });
    expect(problems).toContain('en: "a" is empty');
    expect(problems).toContain('en: "n" must be a string');
  });
});

describe("checkDir", () => {
  it("reports a missing locale file", () => {
    const dir = mkdtempSync(join(tmpdir(), "i18n-"));
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "en.json"), JSON.stringify({ a: "x" }));
      expect(api.checkDir(dir)).toContain("missing de.json");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
