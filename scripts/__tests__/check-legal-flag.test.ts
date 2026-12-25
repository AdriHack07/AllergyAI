import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as legalFlag from "../check-legal-flag.mjs";

const { legalFlagProblem, readApprovedFlag } = legalFlag as {
  legalFlagProblem: (
    approved: boolean,
    labels: string[],
    operator: Record<string, string | null>,
  ) => string | null;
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

  it("allows drafts, and approval only with the label and every detail", () => {
    const full = { operator: "A B", vat: "" };
    expect(legalFlagProblem(false, [], { operator: null })).toBeNull();
    expect(legalFlagProblem(true, ["legal-approved"], full)).toBeNull();
    expect(legalFlagProblem(true, ["needs-human"], full)).toMatch(
      /legal-approved/,
    );
    expect(
      legalFlagProblem(true, ["legal-approved"], { ...full, email: null }),
    ).toMatch(/misses email/);
  });

  it("fails loudly when the flag can't be found", () => {
    expect(() => readApprovedFlag("export const X = 1;")).toThrow();
  });
});
