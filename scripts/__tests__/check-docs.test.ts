import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as docs from "../check-docs.mjs";

const api = docs as {
  missingHeadings: (md: string, headings: string[]) => string[];
  checkDocs: () => string[];
};

describe("check-docs", () => {
  it("finds headings at any level", () => {
    expect(
      api.missingHeadings("# Assets\n\n### Threats\n", [
        "Assets",
        "Threats",
        "Mitigations",
      ]),
    ).toEqual(["Mitigations"]);
  });

  it("passes on the repo", () => {
    expect(api.checkDocs()).toEqual([]);
  });
});
