import { describe, expect, it } from "vitest";
import {
  dayContext,
  hadFactor,
  MEASURED,
  valuesOf,
  withHomeDays,
  type HomeDays,
} from "./days.js";
import { roundLocation } from "./location.js";
import type { ContextSnapshot, DayValues } from "./schemas.js";

const pollen = (birch: number) => ({
  alder: 0,
  birch,
  grass: 0,
  mugwort: 0,
  olive: 0,
  ragweed: 0,
});
const values = (over: Partial<DayValues> = {}): DayValues => ({
  temperature_mean_c: 12,
  temperature_max_c: 18,
  humidity_mean_pct: 60,
  wind_max_kmh: 10,
  precipitation_sum_mm: 0,
  european_aqi_max: 30,
  pollen_mean_grains_m3: pollen(120),
  ...over,
});
const morning: ContextSnapshot = {
  status: "ok",
  temperature_c: 3,
  humidity_pct: 95,
  wind_kmh: 5,
  precipitation_mm: 0,
  pressure_hpa: 1010,
  pollen_grains_m3: pollen(20),
  pollen_status: "ok",
  european_aqi: 25,
  source: "test",
  attribution: "test",
};
const vienna = roundLocation({ lat: 48.21, lon: 16.37 });
const home: HomeDays = {
  home: vienna,
  days: [{ date: "2026-04-10", values: values() }],
  source: "test",
  attribution: "credit",
};
const entry = (over: object = {}) => ({
  context: morning as ContextSnapshot | null,
  location: { ...vienna, source: "home" as const },
  timezone: "UTC",
  ...over,
});
const fill = (e: ReturnType<typeof entry>, date = "2026-04-10") =>
  withHomeDays([e], home, () => date)[0]?.context ?? null;

describe("whole days (AAI-151)", () => {
  it("judges the day, not a cold and damp morning", () => {
    expect(hadFactor(valuesOf(morning), "weather.cold")).toBe(true);
    expect(hadFactor(valuesOf(morning), "weather.humidity_high")).toBe(true);
    const day = valuesOf(fill(entry()));
    expect(hadFactor(day, "weather.cold")).toBe(false);
    expect(hadFactor(day, "weather.humidity_high")).toBe(false);
    expect(hadFactor(day, "pollen.birch")).toBe(true);
  });

  it("fills in entries whose lookup failed, and credits the source", () => {
    const context = fill(entry({ context: null }));
    expect(context).toMatchObject({
      attribution: "credit",
      temperature_c: null,
    });
    expect(hadFactor(valuesOf(context), "pollen.birch")).toBe(true);
  });

  it("leaves entries elsewhere and days without data alone", () => {
    const graz = {
      ...roundLocation({ lat: 47.07, lon: 15.44 }),
      source: "home",
    };
    expect(fill(entry({ location: graz }))).toBe(morning);
    expect(fill(entry(), "2026-04-11")).toBe(morning);
    expect(withHomeDays([entry()], null, () => "")[0]?.context).toBe(morning);
  });

  it("says null, not absent, for what a day can't tell", () => {
    const empty = valuesOf({ status: "unavailable", reason: "no_location" });
    for (const { triggerId } of MEASURED)
      expect(hadFactor(empty, triggerId)).toBeNull();
    expect(hadFactor(values(), "animal.cat")).toBeNull();
    const noPollen = dayContext(values({ pollen_mean_grains_m3: null }));
    expect(noPollen).toMatchObject({ pollen_status: "unavailable" });
  });

  it.each([
    [
      "air_quality.aqi_poor",
      { european_aqi_max: 60 },
      { european_aqi_max: 59 },
    ],
    ["weather.hot", { temperature_max_c: 30 }, { temperature_max_c: 29 }],
    ["weather.cold", { temperature_mean_c: 5 }, { temperature_mean_c: 6 }],
    ["weather.wind_strong", { wind_max_kmh: 30 }, { wind_max_kmh: 29 }],
    [
      "weather.rain",
      { precipitation_sum_mm: 1 },
      { precipitation_sum_mm: 0.9 },
    ],
    [
      "weather.humidity_high",
      { humidity_mean_pct: 80 },
      { humidity_mean_pct: 79 },
    ],
  ])("%s has a limit", (id, there, not) => {
    expect(hadFactor(values(there), id)).toBe(true);
    expect(hadFactor(values(not), id)).toBe(false);
  });
});

describe("fine dust and ozone (AAI-171)", () => {
  const day = (pm: number | null | undefined, ozone?: number | null) => ({
    ...valuesOf(null),
    pm2_5_mean_ugm3: pm,
    ozone_max_ugm3: ozone,
  });

  it("counts from the daily marks", () => {
    expect(hadFactor(day(15), "air_quality.fine_dust")).toBe(true);
    expect(hadFactor(day(14.9), "air_quality.fine_dust")).toBe(false);
    expect(hadFactor(day(0, 120), "air_quality.ozone")).toBe(true);
    expect(hadFactor(day(0, 119), "air_quality.ozone")).toBe(false);
  });

  it("can't tell for days stored before these were asked for", () => {
    expect(hadFactor(day(undefined), "air_quality.fine_dust")).toBeNull();
    expect(hadFactor(day(null, null), "air_quality.ozone")).toBeNull();
  });
});
