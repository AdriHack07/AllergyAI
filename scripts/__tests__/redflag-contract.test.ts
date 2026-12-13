// Red-flag contract (DECISIONS D13). Locked by config/safety-lock.json.
//
// Until AAI-018 creates packages/core/src/redflags.ts this suite only checks the fixture.
// From then on every case in fixtures/redflags/contract-cases.json must pass, in CI and in
// the grinder's test step. The module must export:
//
//   detectRedFlags(input: {
//     symptoms: string[]; severity: number;
//     onset_to_peak_minutes: number | null; notes?: string | null;
//   }): { red_flag: boolean; rule_ids: string[] }
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

interface ContractCase {
  id: string;
  input: {
    symptoms: string[];
    severity: number;
    onset_to_peak_minutes: number | null;
    notes?: string | null;
  };
  expect: { red_flag: boolean; rule_ids_include?: string[] };
}
type Detect = (input: ContractCase["input"]) => {
  red_flag: boolean;
  rule_ids: string[];
};

const ROOT = resolve(import.meta.dirname, "../..");
const MODULE = resolve(ROOT, "packages/core/src/redflags.ts");
const cases = (
  JSON.parse(
    readFileSync(
      resolve(ROOT, "fixtures/redflags/contract-cases.json"),
      "utf8",
    ),
  ) as { cases: ContractCase[] }
).cases;
const ruleIds = new Set(
  (
    JSON.parse(
      readFileSync(resolve(ROOT, "config/red-flags.json"), "utf8"),
    ) as { rules: { id: string }[] }
  ).rules.map((r) => r.id),
);

describe("red-flag contract fixture", () => {
  it("has positive and negative cases and only known rule ids", () => {
    expect(cases.some((c) => c.expect.red_flag)).toBe(true);
    expect(cases.some((c) => !c.expect.red_flag)).toBe(true);
    for (const c of cases) {
      for (const id of c.expect.rule_ids_include ?? []) {
        expect(ruleIds.has(id), `${c.id}: unknown rule ${id}`).toBe(true);
      }
    }
  });

  it("covers every rule in config/red-flags.json", () => {
    const covered = new Set(
      cases.flatMap((c) => c.expect.rule_ids_include ?? []),
    );
    expect([...ruleIds].filter((id) => !covered.has(id))).toEqual([]);
  });
});

describe.runIf(existsSync(MODULE))("detectRedFlags contract", () => {
  it.each(cases.map((c) => [c.id, c] as const))("%s", async (_id, c) => {
    const mod: unknown = await import(pathToFileURL(MODULE).href);
    const detect = (mod as { detectRedFlags?: unknown }).detectRedFlags;
    expect(typeof detect, "redflags.ts must export detectRedFlags").toBe(
      "function",
    );
    const out = (detect as Detect)(c.input);
    expect(out.red_flag).toBe(c.expect.red_flag);
    for (const id of c.expect.rule_ids_include ?? []) {
      expect(out.rule_ids).toContain(id);
    }
    if (!c.expect.red_flag) expect(out.rule_ids).toEqual([]);
  });
});
