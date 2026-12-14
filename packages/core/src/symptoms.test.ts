import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SYMPTOMS, isSymptomCode } from "./symptoms.js";

interface RedFlagRule {
  id: string;
  symptom_codes?: string[];
}

const redFlags = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../config/red-flags.json", import.meta.url)),
    "utf8",
  ),
) as { rules: RedFlagRule[] };

describe("symptom list", () => {
  it("has unique codes", () => {
    const codes = SYMPTOMS.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("has non-empty EN and DE labels for every code", () => {
    for (const s of SYMPTOMS) {
      expect(s.label.en.trim()).not.toBe("");
      expect(s.label.de.trim()).not.toBe("");
    }
  });

  it("contains every symptom code referenced by config/red-flags.json", () => {
    const missing = redFlags.rules
      .flatMap((r) => r.symptom_codes ?? [])
      .filter((c) => !isSymptomCode(c));
    expect(missing).toEqual([]);
  });
});
