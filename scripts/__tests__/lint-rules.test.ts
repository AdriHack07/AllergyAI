import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ESLint } from "eslint";
import { afterAll, describe, expect, it } from "vitest";

// Lints real files inside packages/core/src so the typed rules (no-floating-promises) see a TS project.
const repoRoot = resolve(import.meta.dirname, "../..");
const tmpDir = mkdtempSync(join(repoRoot, "packages/core/src/__lint_fixture_"));

afterAll(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

async function lint(source: string): Promise<string[]> {
  const file = join(tmpDir, `case-${String(Math.random()).slice(2)}.ts`);
  writeFileSync(file, source);
  const eslint = new ESLint({ cwd: repoRoot });
  const [result] = await eslint.lintFiles([file]);
  return (result?.messages ?? []).map((m) => m.ruleId ?? "fatal");
}

describe("lint rules (CLAUDE.md code conventions)", () => {
  it("rejects explicit any", async () => {
    const rules = await lint("export const x: any = 1;\n");
    expect(rules).toContain("@typescript-eslint/no-explicit-any");
  });

  it("rejects floating promises", async () => {
    const rules = await lint("async function f(): Promise<void> {}\nf();\n");
    expect(rules).toContain("@typescript-eslint/no-floating-promises");
  });

  it("rejects non-null assertions outside tests", async () => {
    const rules = await lint(
      "export function f(a: string | undefined): string {\n  return a!;\n}\n",
    );
    expect(rules).toContain("@typescript-eslint/no-non-null-assertion");
  });

  it("accepts clean code", async () => {
    const rules = await lint("export const x: number = 1;\n");
    expect(rules).toEqual([]);
  });
}, 60_000);
