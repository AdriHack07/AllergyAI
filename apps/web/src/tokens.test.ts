import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8").toLowerCase();

describe("shared design tokens (AAI-039)", () => {
  it("the landing CSS uses the app's colour values", () => {
    // Read as text: the app's tokens module is React Native code, not importable here.
    const app = read("../../mobile/src/theme/tokens.ts");
    const css = read("./styles/tokens.css");
    const colors = [...app.matchAll(/^\s+(\w+): "(#[0-9a-f]{6})",$/gm)];
    expect(colors.length).toBeGreaterThan(8);
    for (const key of [
      "bg",
      "surface",
      "text",
      "primary",
      "danger",
      "chevron",
      "focus",
      "symptoms",
    ]) {
      const hex = colors.find((m) => m[1] === key.toLowerCase())?.[2];
      expect(hex, key).toBeTruthy();
      expect(css).toContain(hex);
    }
  });

  it("the faces use the app's colours", () => {
    const app = read("../../mobile/src/theme/tokens.ts");
    const css = read("./styles/tokens.css");
    const scale = app.split("lightseverity: ")[1]?.split("];")[0] ?? "";
    const levels = [
      ...scale.matchAll(/fill: "(#[0-9a-f]{6})", text: "(#[0-9a-f]{6})"/g),
    ];
    expect(levels).toHaveLength(4);
    levels.forEach(([, fill, text], i) => {
      expect(css).toContain(`--severity-${String(i)}: ${String(fill)};`);
      expect(css).toContain(`--severity-text-${String(i)}: ${String(text)};`);
    });
  });
});
