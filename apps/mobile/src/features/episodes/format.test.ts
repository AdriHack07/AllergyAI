import type { StoredEpisode } from "../../backend";
import {
  dayLabel,
  groupByDay,
  localDayKey,
  symptomLabel,
  topContext,
} from "./format";
import type { ContextSnapshot } from "core";

const ep = (id: string, started: Date): StoredEpisode => ({
  id,
  started_at: started.toISOString(),
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag: false,
  red_flag_rules: [],
  created_at: started.toISOString(),
  updated_at: started.toISOString(),
});

describe("timeline grouping", () => {
  const now = new Date(2026, 11, 14, 18, 0);
  it("groups by local day, newest first", () => {
    const groups = groupByDay([
      ep("a", new Date(2026, 11, 14, 8, 0)),
      ep("b", new Date(2026, 11, 13, 22, 0)),
      ep("c", new Date(2026, 11, 14, 12, 0)),
    ]);
    expect(groups.map((g) => [g.dayKey, g.episodes.map((e) => e.id)])).toEqual([
      ["2026-12-14", ["c", "a"]],
      ["2026-12-13", ["b"]],
    ]);
  });

  it("labels today, yesterday and older dates", () => {
    expect(dayLabel(localDayKey(now), "en", now)).toEqual({ kind: "today" });
    expect(dayLabel("2026-12-13", "de", now)).toEqual({ kind: "yesterday" });
    expect(dayLabel("2026-12-01", "en", now)).toEqual({
      kind: "date",
      text: "Tuesday, December 1, 2026",
    });
  });

  it("labels symptoms in the UI language", () => {
    expect(symptomLabel("itchy_eyes", "de")).toBe("Juckende Augen");
  });
});

describe("topContext", () => {
  const ok: ContextSnapshot = {
    status: "ok",
    temperature_c: 14,
    humidity_pct: 52,
    wind_kmh: 12,
    precipitation_mm: 0,
    pressure_hpa: 1016,
    pollen_grains_m3: {
      alder: 0,
      birch: 9999,
      grass: 0,
      mugwort: 0,
      olive: 0,
      ragweed: 0,
    },
    pollen_status: "ok",
    european_aqi: 140,
    source: "mock",
    attribution: "mock",
  };

  it("prefers high pollen, then poor air, and never guesses", () => {
    expect(topContext(ok)).toEqual({ kind: "pollen", type: "birch" });
    expect(topContext({ ...ok, pollen_grains_m3: null })).toEqual({
      kind: "poorAir",
    });
    expect(
      topContext({ ...ok, pollen_grains_m3: null, european_aqi: 20 }),
    ).toBeNull();
    expect(topContext(null)).toBeNull();
  });
});
