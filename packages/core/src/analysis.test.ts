import { describe, expect, it } from "vitest";
import {
  analyse,
  factorBand,
  factorThreshold,
  factorVariable,
  mainPollen,
  settleBand,
} from "./analysis.js";
import { valuesOf } from "./days.js";
import { COLD, MEDICINE } from "./features.js";
import { demoCheckIns, demoEpisodes } from "./demo.js";
import type { CheckIn, ContextSnapshot, Episode } from "./schemas.js";
import { weeklyAverage, weeklyCounts } from "./trends.js";

const now = new Date("2026-05-15T12:00:00Z");
const DAY = 86_400_000;
const at = (daysAgo: number) =>
  new Date(now.getTime() - daysAgo * DAY).toISOString();
const dayOf = (iso: string) => iso.slice(0, 10);

const ctx = (
  birch: number | null,
  aqi: number | null = 20,
): ContextSnapshot => ({
  status: "ok",
  temperature_c: 15,
  humidity_pct: 50,
  wind_kmh: 5,
  precipitation_mm: 0,
  pressure_hpa: 1010,
  pollen_grains_m3:
    birch === null
      ? null
      : { alder: 0, birch, grass: 0, mugwort: 0, olive: 0, ragweed: 0 },
  pollen_status: birch === null ? "out_of_coverage" : "ok",
  european_aqi: aqi,
  source: "test",
  attribution: "test",
});

let n = 0;
const episode = (daysAgo: number, over: Partial<Episode> = {}): Episode => ({
  id: `e${String((n += 1))}`,
  started_at: at(daysAgo),
  timezone: "UTC",
  severity: 2,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: ctx(200),
  ...over,
});
const fine = (daysAgo: number, over: Partial<CheckIn> = {}): CheckIn => ({
  id: `c${String((n += 1))}`,
  checked_at: at(daysAgo),
  timezone: "UTC",
  exposures: [],
  location: null,
  context: ctx(0),
  ...over,
});
const range = (count: number, from = 0, step = 1) =>
  Array.from({ length: count }, (_, i) => from + i * step);
const run = (
  episodes: Episode[],
  checkIns: CheckIn[],
  over: {
    weeks?: number;
    symptom?: string | null;
    known?: string[];
  } = {},
) => analyse({ episodes, checkIns, now, weeks: 8, dayOf, ...over });
const birch = (a: ReturnType<typeof run>) =>
  a.factors.find((f) => f.triggerId === "pollen.birch");

describe("factorBand (FLOW-V2.md §6)", () => {
  const s = (w: number, known: number) => ({ with: w, known });
  it.each([
    ["2 matching episodes", s(2, 2), s(0, 10), "insufficient"],
    ["3 matching episodes", s(3, 3), s(0, 10), "low"],
    ["2 fine days with data", s(9, 9), s(0, 2), "insufficient"],
    ["3 fine days with data", s(9, 9), s(0, 3), "moderate"],
    ["no fine days", s(9, 9), s(0, 0), "insufficient"],
    ["as common on fine days", s(6, 12), s(5, 10), "insufficient"],
    ["more common on fine days", s(6, 12), s(9, 10), "insufficient"],
    ["5 matching is at most low", s(5, 5), s(0, 10), "low"],
    ["6 matching, all of them", s(6, 6), s(0, 10), "moderate"],
    ["exactly 60 % of episodes", s(6, 10), s(0, 10), "moderate"],
    ["just under 60 %", s(59, 100), s(0, 10), "low"],
    ["exactly half as common on fine days", s(8, 10), s(4, 10), "low"],
    ["less than half as common", s(8, 10), s(3, 10), "moderate"],
  ] as const)("%s", (_, episodes, fineDays, band) => {
    expect(factorBand(episodes, fineDays)).toBe(band);
  });
});

describe("analyse", () => {
  it("counts a factor in episodes and on fine days", () => {
    const a = run(
      [
        ...range(6, 1, 2).map((d) => episode(d)),
        ...range(2, 13, 2).map((d) => episode(d, { context: ctx(10) })),
      ],
      [...range(4, 2, 2).map((d) => fine(d)), fine(10, { context: ctx(150) })],
    );
    expect(a.episodes).toHaveLength(8);
    expect(a.fineDays).toBe(5);
    expect(birch(a)).toMatchObject({
      episodes: { with: 6, known: 8 },
      otherDays: { with: 1, known: 5 },
      band: "moderate",
    });
  });

  it("leaves entries without the data out, never counting them as absent", () => {
    const a = run(
      [
        ...range(3, 1, 2).map((d) => episode(d)),
        episode(7, { context: null }),
        episode(9, { context: ctx(null, 80) }),
      ],
      [fine(2), fine(4, { context: null }), fine(6, { context: ctx(null) })],
    );
    expect(birch(a)).toMatchObject({
      episodes: { with: 3, known: 3 },
      otherDays: { with: 0, known: 1 },
      band: "insufficient",
    });
    expect(
      a.factors.find((f) => f.triggerId === "air_quality.aqi_poor"),
    ).toMatchObject({ episodes: { with: 1, known: 4 } });
  });

  it("a day with an episode is not a fine day, whatever the symptom filter", () => {
    const episodes = [
      episode(1),
      episode(3),
      episode(5),
      episode(7, { symptoms: ["cough"] }),
    ];
    const checkIns = [fine(1), fine(2), fine(2), fine(7)];
    expect(run(episodes, checkIns).fineDays).toBe(1);
    const a = run(episodes, checkIns, { symptom: "cough" });
    expect(a.episodes).toHaveLength(1);
    expect(a.fineDays).toBe(1);
  });

  it("uses whole weeks from Monday, the same as the weekly chart", () => {
    const episodes = range(100, 0).map((d) => episode(d));
    for (const weeks of [4, 8, 12]) {
      const a = run(episodes, [], { weeks });
      const chart = weeklyCounts(episodes, now, weeks);
      expect(a.window).toEqual({ start: chart[0]?.weekStart, end: at(0) });
      expect(a.episodes).toHaveLength(
        chart.reduce((sum, w) => sum + w.count, 0),
      );
    }
    expect(run([], [fine(2), fine(40)], { weeks: 4 }).fineDays).toBe(1);
  });

  it("can't judge a logged exposure while fine days don't say what was around", () => {
    const outdoors = [{ category: "outdoors" as const, item: "outdoors" }];
    const episodes = range(7, 1, 2).map((d) =>
      episode(d, { exposures: outdoors, context: null }),
    );
    const quiet = range(5, 2, 2).map((d) => fine(d));
    const [silent] = run(episodes, quiet).factors;
    expect(silent).toMatchObject({
      triggerId: "activity.outdoors",
      episodes: { with: 7, known: 7 },
      otherDays: { with: 0, known: 0 },
      band: "insufficient",
    });
    const told = range(4, 2, 2).map((d) =>
      fine(d, { exposures: [{ category: "animal", item: "cat" }] }),
    );
    expect(run(episodes, told).factors[0]).toMatchObject({
      otherDays: { with: 0, known: 4 },
      band: "moderate",
    });
  });

  it("holds back what could be coincidence, and says so", () => {
    // 3 of 5 against 1 of 4: the counts alone would allow "low".
    const a = run(
      [
        ...range(3, 1, 2).map((d) => episode(d)),
        episode(7, { context: ctx(0) }),
        episode(9, { context: ctx(0) }),
      ],
      [...range(3, 2, 2).map((d) => fine(d)), fine(8, { context: ctx(200) })],
    );
    expect(factorBand({ with: 3, known: 5 }, { with: 1, known: 4 })).toBe(
      "low",
    );
    expect(birch(a)).toMatchObject({
      band: "insufficient",
      heldBack: { by: "chance" },
    });
  });

  it("counts several entries on one day once", () => {
    const sameDay = range(9).map((i) =>
      episode(1, { started_at: `2026-05-14T0${String(i)}:00:00Z` }),
    );
    const a = run(
      sameDay,
      range(9, 2).map((d) => fine(d)),
    );
    expect(birch(a)).toMatchObject({
      episodes: { with: 9, known: 9 },
      band: "insufficient",
    });
  });

  it("settles a band from the verdict", () => {
    const v = { chance: 0.001, explainedBy: null, shared: false };
    expect(settleBand("moderate", v)).toEqual({
      band: "moderate",
      heldBack: null,
    });
    expect(settleBand("moderate", { ...v, shared: true }).band).toBe("low");
    expect(settleBand("moderate", { ...v, chance: 0.05 }).band).toBe("low");
    expect(settleBand("low", { ...v, explainedBy: "x.y" })).toEqual({
      band: "insufficient",
      heldBack: { by: "factor", triggerId: "x.y" },
    });
    // The counts stay an upper limit: a good fit never lifts a band.
    expect(settleBand("insufficient", v).band).toBe("insufficient");
  });

  it("takes 'none of these' as an answer", () => {
    const outdoors = [{ category: "outdoors" as const, item: "outdoors" }];
    const a = run(
      range(7, 1, 2).map((d) =>
        episode(d, { exposures: outdoors, context: null }),
      ),
      range(7, 2, 2).map((d) =>
        fine(d, { context: null, exposures_noted: true }),
      ),
    );
    expect(a.factors[0]).toMatchObject({
      otherDays: { with: 0, known: 7 },
      band: "moderate",
    });
  });

  it("compares with unlogged days between entries while fine days are few", () => {
    const homeDays = range(60).map((d) => ({
      date: dayOf(at(d)),
      values: valuesOf(ctx(0)),
    }));
    const episodes = range(8, 2, 4).map((d) => episode(d));
    const few = analyse({
      episodes,
      checkIns: [],
      homeDays,
      now,
      weeks: 8,
      dayOf,
    });
    // Day 2 to day 30, without the eight days that have an episode.
    expect(few.unloggedDays).toBe(21);
    expect(birch(few)).toMatchObject({
      otherDays: { with: 0, known: 21 },
      band: "moderate",
    });
    const enough = analyse({
      episodes,
      checkIns: range(8, 3, 4).map((d) => fine(d)),
      homeDays,
      now,
      weeks: 8,
      dayOf,
    });
    expect(enough.unloggedDays).toBe(0);
  });

  it("lists what a factor is hard to separate from, and sorts by band", () => {
    const a = run(
      [
        ...range(6, 1, 2).map((d) => episode(d)),
        episode(13, { context: ctx(200, 90) }),
        episode(15, { context: ctx(200, 90) }),
      ],
      range(4, 2, 2).map((d) => fine(d)),
    );
    expect(a.factors.map((f) => [f.triggerId, f.band])).toEqual([
      ["pollen.birch", "moderate"],
      ["air_quality.aqi_poor", "insufficient"],
    ]);
    expect(birch(a)?.overlaps).toEqual([
      { triggerId: "air_quality.aqi_poor", count: 2 },
    ]);
  });

  it("leaves out days with a cold, good or bad, and never names it (AAI-170)", () => {
    const a = run(
      [
        ...range(5, 1, 2).map((d) => episode(d)),
        // Bad days without any pollen, because of a cold.
        ...range(4, 21).map((d) =>
          episode(d, { context: ctx(0), exposures: [COLD] }),
        ),
      ],
      [
        ...range(4, 2, 2).map((d) => fine(d)),
        fine(30, { context: ctx(300), exposures: [COLD] }),
      ],
    );
    expect(a.coldDays).toBe(5);
    expect(birch(a)).toMatchObject({
      episodes: { with: 5, known: 5 },
      otherDays: { with: 0, known: 4 },
    });
    expect(a.factors.map((f) => f.triggerId)).toEqual(["pollen.birch"]);
    // The entries themselves still count as entries.
    expect(a.episodes).toHaveLength(9);
  });

  it("doesn't let a fine day with medicine clear what was around", () => {
    const a = run(
      range(5, 1, 2).map((d) => episode(d, { exposures: [MEDICINE] })),
      [
        ...range(4, 2, 2).map((d) => fine(d)),
        fine(12, { context: ctx(300), exposures: [MEDICINE] }),
      ],
    );
    expect(a.medicineDays).toBe(1);
    // Symptoms in spite of medicine still count.
    expect(birch(a)).toMatchObject({
      episodes: { with: 5, known: 5 },
      otherDays: { with: 0, known: 4 },
    });
    expect(a.factors.map((f) => f.triggerId)).toEqual(["pollen.birch"]);
  });

  it("asks for less proof of what is already known, but not for none", () => {
    // Animals on all three bad days and on none of the three fine ones, among ten others.
    const around = (i: number, animals: boolean) => ({
      context: null,
      exposures: [
        ...(animals ? [{ category: "animal" as const, item: "animals" }] : []),
        ...range(10)
          .filter((k) => (k + i) % 2 === 0)
          .map((k) => ({
            category: "food" as const,
            item: `food ${String(k)}`,
          })),
      ],
    });
    const some = range(3).map((i) => episode(1 + 2 * i, around(i, true)));
    const good = range(3).map((i) => fine(2 + 2 * i, around(i, false)));
    const animals = (a: ReturnType<typeof run>) =>
      a.factors.find((f) => f.triggerId === "animal.animals");
    const known = ["animal.animals"];
    expect(animals(run(some, good))).toMatchObject({
      band: "insufficient",
      heldBack: { by: "chance" },
    });
    expect(animals(run(some, good, { known }))?.band).toBe("low");
    const same = range(3).map((i) => fine(2 + 2 * i, around(i, true)));
    expect(animals(run(some, same, { known }))?.band).toBe("insufficient");
  });

  it("has nothing to say without entries", () => {
    expect(run([], [])).toMatchObject({ episodes: [], factors: [] });
  });

  it("finds birch in the demo season", () => {
    const a = run(
      demoEpisodes(now).map((e) => ({ ...e, id: e.demo_key })),
      demoCheckIns(now).map((c, i) => ({ ...c, id: String(i) })),
    );
    expect(a.factors[0]?.triggerId).toBe("pollen.birch");
    expect(a.factors[0]?.band).toBe("moderate");
  });
});

describe("chart helpers", () => {
  it("picks the pollen that stands out most, birch by default", () => {
    const grass = ctx(90);
    if (grass.status === "ok" && grass.pollen_grains_m3)
      grass.pollen_grains_m3.grass = 60;
    expect(mainPollen([{ context: grass }])).toBe("grass");
    expect(mainPollen([{ context: null }])).toBe("birch");
  });

  it("averages per week in step with the episode counts, null without data", () => {
    const entries = [
      { at: at(0), context: ctx(100) },
      { at: at(1), context: ctx(200) },
      { at: at(1), context: null },
      { at: at(8), context: ctx(30) },
      { at: at(400), context: ctx(999) },
    ];
    const variable = { kind: "pollen", type: "birch" } as const;
    expect(weeklyAverage(entries, variable, now, 4)).toEqual([
      null,
      null,
      30,
      150,
    ]);
    expect(weeklyCounts([], now, 4)).toHaveLength(4);
  });

  it("knows which factors have levels", () => {
    expect(factorVariable("pollen.grass")).toEqual({
      kind: "pollen",
      type: "grass",
    });
    expect(factorVariable("activity.outdoors")).toBeNull();
    expect(factorThreshold("pollen.birch")).toBe(100);
    expect(factorThreshold("air_quality.aqi_poor")).toBe(60);
    expect(factorThreshold("air_quality.fine_dust")).toBe(15);
    expect(factorThreshold("air_quality.ozone")).toBe(120);
    expect(factorThreshold("weather.rain")).toBeNull();
  });
});
