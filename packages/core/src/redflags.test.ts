import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  detectRedFlags,
  emergencyDialNumber,
  emergencyMessage,
  normalizeText,
} from "./redflags.js";

const config = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../../../config/red-flags.json", import.meta.url)),
    "utf8",
  ),
) as { message: { en: string; de: string }; rules: { id: string }[] };

const base = {
  symptoms: ["sneezing"],
  severity: 1,
  onset_to_peak_minutes: null,
};
const notes = (text: string) => detectRedFlags({ ...base, notes: text });

// Each rule: ≥ 2 positive and ≥ 2 negative note cases per language.
const CASES: Record<
  string,
  { en: [string[], string[]]; de: [string[], string[]] }
> = {
  breathing: {
    en: [
      [
        "I had trouble breathing on the bus",
        "Felt short of breath after running",
      ],
      ["Breathing was normal", "Took a deep breath of fresh air"],
    ],
    de: [
      ["Plötzlich Atemnot im Park", "Ich bekam keine Luft mehr"],
      ["Atmung ganz normal", "Habe tief durchgeatmet"],
    ],
  },
  throat_tongue_swelling: {
    en: [
      ["My throat swollen after dinner", "Swollen lips after the cake"],
      ["Throat felt a bit scratchy", "Lips were dry"],
    ],
    de: [
      ["Zunge geschwollen nach dem Essen", "Ich kann nicht schlucken"],
      ["Hals kratzt etwas", "Trockene Lippen im Winter"],
    ],
  },
  fainting: {
    en: [
      ["I passed out for a moment", "Almost blacked out in the shop"],
      ["Felt tired after lunch", "A bit dizzy when I stood up"],
    ],
    de: [
      ["Bin kurz ohnmächtig geworden", "War kurz bewusstlos"],
      ["Etwas müde am Abend", "Kurz schwindelig beim Aufstehen"],
    ],
  },
  rapid_worsening: {
    en: [
      ["Rash spreading fast", "It is getting worse fast"],
      ["Getting better slowly", "Rash spreading slowly over days"],
    ],
    de: [
      ["Es wird schnell schlimmer", "Der Ausschlag breitet sich schnell aus"],
      ["Wird langsam besser", "Ausschlag blieb gleich"],
    ],
  },
  anaphylaxis_mention: {
    en: [
      ["Used my EpiPen today", "Doctor once said anaphylactic reaction"],
      ["Took a walk in the park", "Pen ran out of ink"],
    ],
    de: [
      ["Anaphylaxie vor Jahren", "EpiPen benutzt nach dem Stich"],
      ["Spaziergang im Park", "Stift war leer"],
    ],
  },
};

describe("detectRedFlags", () => {
  it("has note cases for every configured rule", () => {
    expect(Object.keys(CASES).sort()).toEqual(
      config.rules.map((r) => r.id).sort(),
    );
  });

  for (const [ruleId, langs] of Object.entries(CASES)) {
    for (const [lang, [positives, negatives]] of Object.entries(langs)) {
      it.each(positives)(`${ruleId} (${lang}) flags: %s`, (text) => {
        expect(notes(text).rule_ids).toContain(ruleId);
      });
      it.each(negatives)(`${ruleId} (${lang}) does not flag: %s`, (text) => {
        expect(notes(text).rule_ids).not.toContain(ruleId);
      });
    }
  }

  it("flags by symptom code alone", () => {
    expect(
      detectRedFlags({ ...base, symptoms: ["throat_swelling"] }).rule_ids,
    ).toEqual(["throat_tongue_swelling"]);
  });

  it("applies the severity rule (severity 3, peak within 30 min)", () => {
    const at = (min: number | null) =>
      detectRedFlags({ ...base, severity: 3, onset_to_peak_minutes: min });
    expect(at(30).red_flag).toBe(true);
    expect(at(31).red_flag).toBe(false);
    expect(at(null).red_flag).toBe(false);
    expect(
      detectRedFlags({ ...base, severity: 2, onset_to_peak_minutes: 5 })
        .red_flag,
    ).toBe(false);
  });

  it('keeps "no trouble breathing" flagged (documented known false positive: safer)', () => {
    expect(notes("no trouble breathing, just sneezing").red_flag).toBe(true);
  });

  it("matches keywords from both languages whatever the UI language", () => {
    expect(notes("heute Atemnot").rule_ids).toEqual(["breathing"]);
    expect(notes("passed out").rule_ids).toEqual(["fainting"]);
  });

  it("returns no flag for empty input", () => {
    expect(detectRedFlags({ ...base, symptoms: [], notes: null })).toEqual({
      red_flag: false,
      rule_ids: [],
    });
  });
});

describe("normalizeText", () => {
  it("maps umlauts, apostrophes and case", () => {
    expect(normalizeText("Ohnmächtig  CAN’T Größe")).toBe(
      "ohnmaechtig can't groesse",
    );
  });
});

describe("emergency message", () => {
  it("comes only from config/red-flags.json", () => {
    expect(emergencyMessage("en")).toBe(
      config.message.en.replace("{emergency_number}", "112"),
    );
    expect(emergencyMessage("de", "AT")).toBe(
      config.message.de.replace("{emergency_number}", "112 / 144"),
    );
  });

  it("dials the first number", () => {
    expect(emergencyDialNumber("AT")).toBe("112");
    expect(emergencyDialNumber()).toBe("112");
  });
});
