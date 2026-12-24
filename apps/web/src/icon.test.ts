import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the same icon as the app", () => {
  const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), "utf8");
  expect(read("../public/icon.svg")).toBe(read("../../mobile/assets/icon.svg"));
});
