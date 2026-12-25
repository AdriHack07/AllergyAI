import {
  bannedPhraseHits,
  demoCheckIns,
  demoEpisodes,
  HypothesisReport,
} from "core";
import type { StoredEpisode } from "../../backend";
import { createI18n } from "../../i18n";
import { buildDemoReport, triggerLabel } from "./demoReport";
import { episodeBasis } from "./store";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const asOf = new Date("2026-05-20T12:00:00Z");
const stored = (count?: number): StoredEpisode[] =>
  demoEpisodes(asOf, count).map(({ demo_key, ...e }) => ({
    ...e,
    id: demo_key,
    red_flag: false,
    red_flag_rules: [],
    created_at: e.started_at,
    updated_at: e.started_at,
  }));
const build = (episodes: StoredEpisode[], locale: "en" | "de" = "en") =>
  buildDemoReport(episodes, locale, asOf, createI18n(locale).t);

describe("demo report (AAI-029 on the mock backend)", () => {
  it.each(["en", "de"] as const)(
    "is schema-valid and free of banned phrases (%s)",
    (locale) => {
      const report = build(stored(), locale);
      expect(HypothesisReport.safeParse(report).success).toBe(true);
      expect(bannedPhraseHits(report)).toEqual([]);
      expect(report.locale).toBe(locale);
      expect(report.limitations.join(" ")).toMatch(/Demo/);
    },
  );

  it("ranks the seeded birch season first, never above moderate", () => {
    const report = buildDemoReport(
      stored(),
      "en",
      asOf,
      createI18n("en").t,
      demoCheckIns(asOf).map((c, i) => ({ ...c, id: String(i) })),
    );
    expect(report.overall_status).toBe("possible_patterns");
    expect(report.hypotheses[0]?.trigger_label).toBe("Birch pollen");
    for (const h of report.hypotheses)
      expect(["insufficient", "low", "moderate"]).toContain(h.confidence_band);
    expect(report.sample_size).toBeGreaterThanOrEqual(6);
  });

  it("clamps every band to insufficient below 3 episodes", () => {
    const report = build(stored(2));
    expect(report.sample_size).toBe(2);
    expect(report.overall_status).toBe("insufficient_evidence");
    for (const h of report.hypotheses)
      expect(h.confidence_band).toBe("insufficient");
    expect(report.missing_information.map((m) => m.key)).toContain(
      "more_episodes",
    );
  });

  it("names the popup's exposures in the person's language", () => {
    const name = (id: string) => triggerLabel(id, [], createI18n("de").t);
    expect(name("exposure.cleaning_products")).toBe("Putzmittel");
    expect(name("exposure.outdoors")).toBe("Draußen");
  });

  it("takes red flags from the episodes, not from the draft", () => {
    const episodes = stored(4);
    const first = episodes[0];
    if (!first) throw new Error("no episodes");
    episodes[0] = { ...first, red_flag: true, red_flag_rules: ["breathing"] };
    const report = build(episodes);
    expect(report.red_flag).toEqual({
      present: true,
      matched_rules: ["breathing"],
    });
  });

  it("names the app's own chips in the reader's language", () => {
    const label = (locale: "en" | "de") =>
      triggerLabel("household.cleaning_products", [], createI18n(locale).t);
    expect(label("en")).toBe("Cleaning products");
    expect(label("de")).toBe("Putzmittel");
  });

  it("labels logged exposures with the text the user typed", () => {
    const episodes = stored(4).map((e) => ({
      ...e,
      context: null,
      exposures: [{ category: "food" as const, item: "Cashew nuts" }],
    }));
    const report = build(episodes);
    expect(report.hypotheses[0]).toMatchObject({
      trigger_id: "food.cashew_nuts",
      trigger_label: "Cashew nuts",
    });
  });

  it("uses symptom-free check-ins as counterevidence (AAI-044)", () => {
    const episodes = stored();
    const checkIns = demoCheckIns(asOf).map((c, i) => ({
      ...c,
      id: `c${String(i)}`,
    }));
    const report = buildDemoReport(
      episodes,
      "en",
      asOf,
      createI18n("en").t,
      checkIns,
    );
    const birch = report.hypotheses.find(
      (h) => h.trigger_id === "pollen.birch",
    );
    expect(birch?.counterevidence[0]?.statement).toBe(
      "Birch pollen was also there on 5 of 12 fine days.",
    );
    expect(bannedPhraseHits(report)).toEqual([]);
  });

  it("changes its basis when an episode is added, edited or deleted", () => {
    const episodes = stored(3);
    const before = episodeBasis(episodes);
    expect(episodeBasis(episodes.slice(1))).not.toBe(before);
    const edited = episodes.map((e, i) =>
      i === 0 ? { ...e, updated_at: "2026-05-21T00:00:00.000Z" } : e,
    );
    expect(episodeBasis(edited)).not.toBe(before);
    expect(episodeBasis([...episodes])).toBe(before);
    expect(episodeBasis(episodes, 1)).not.toBe(before);
  });
});
