import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as legalFlag from "../check-legal-flag.mjs";

const { legalFlagProblem, readApprovedFlag } = legalFlag as {
  legalFlagProblem: (approved: boolean, labels: string[]) => string | null;
  readApprovedFlag: (source: string) => boolean;
};

describe("legal flag check (AAI-042)", () => {
  it("reads the flag from apps/web/src/legal.ts (a draft today)", () => {
    const source = readFileSync(
      new URL("../../apps/web/src/legal.ts", import.meta.url),
      "utf8",
    );
    expect(readApprovedFlag(source)).toBe(false);
  });

  it("allows drafts, and approval only with the legal-approved label", () => {
    expect(legalFlagProblem(false, [])).toBeNull();
    expect(legalFlagProblem(true, ["legal-approved"])).toBeNull();
    expect(legalFlagProblem(true, ["needs-human"])).toMatch(/legal-approved/);
  });

  it("fails loudly when the flag can't be found", () => {
    expect(() => readApprovedFlag("export const X = 1;")).toThrow();
  });
});
