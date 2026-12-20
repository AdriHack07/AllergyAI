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
      "background",
      "surface",
      "text",
      "primary",
      "danger",
      "border",
      "focus",
    ]) {
      const hex = colors.find((m) => m[1] === key.toLowerCase())?.[2];
      expect(hex, key).toBeTruthy();
      expect(css).toContain(hex);
    }
  });
});
