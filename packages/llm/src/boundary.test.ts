import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repo = fileURLToPath(new URL("../../../", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist" || name.startsWith("."))
      return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|mjs)$/.test(name) ? [path] : [];
  });
}

describe("LLM secret boundary (AGENTS.md: key lives only server-side)", () => {
  it("reads the API key only from process.env.ANTHROPIC_API_KEY", () => {
    const files = sourceFiles(join(repo, "packages/llm/src")).filter(
      (f) => !f.endsWith(".test.ts"),
    );
    const keyReads = files.flatMap((f) =>
      [...readFileSync(f, "utf8").matchAll(/apiKey\s*:\s*([^,}\n]+)/g)].map(
        (m) => m[1]?.trim(),
      ),
    );
    expect(keyReads).toEqual(["process.env.ANTHROPIC_API_KEY"]);
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text).not.toMatch(/sk-ant-/);
      expect(text).not.toMatch(/EXPO_PUBLIC_[A-Z_]*KEY/);
    }
  });

  it("apps/mobile never imports the llm package or the Anthropic SDK", () => {
    const pkg = JSON.parse(
      readFileSync(join(repo, "apps/mobile/package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(Object.keys(deps)).not.toContain("llm");
    expect(Object.keys(deps)).not.toContain("@anthropic-ai/sdk");

    const offenders = sourceFiles(join(repo, "apps/mobile")).filter((f) =>
      /from\s+["'](llm|@anthropic-ai\/sdk)(\/[^"']*)?["']|require\(["'](llm|@anthropic-ai\/sdk)/.test(
        readFileSync(f, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
