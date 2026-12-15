import { describe, expect, it } from "vitest";
import {
  severityByContext,
  topSymptoms,
  weeklyCounts,
  weekStartUtc,
} from "./trends.js";
import type { ContextSnapshot } from "./schemas.js";

const ctx = (birch: number, humidity: number | null): ContextSnapshot => ({
  status: "ok",
  temperature_c: 12,
  humidity_pct: humidity,
  wind_kmh: 5,
  precipitation_mm: 0,
  pressure_hpa: 1015,
  pollen_grains_m3: {
    alder: 0,
    birch,
    grass: 0,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 30,
  source: "fixture",
  attribution: "fixture",
});

describe("trends (AAI-031)", () => {
  it("weeks start on Monday UTC", () => {
    expect(weekStartUtc(new Date("2026-04-15T10:00:00Z")).toISOString()).toBe(
      "2026-04-13T00:00:00.000Z",
    );
    expect(weekStartUtc(new Date("2026-04-19T23:00:00Z")).toISOString()).toBe(
      "2026-04-13T00:00:00.000Z",
    );
  });

  it("counts episodes per week, oldest first, optionally per symptom", () => {
    const now = new Date("2026-04-15T12:00:00Z");
    const eps = [
      { started_at: "2026-04-14T08:00:00Z", symptoms: ["sneezing"] },
      { started_at: "2026-04-13T08:00:00Z", symptoms: ["cough"] },
      { started_at: "2026-04-07T08:00:00Z", symptoms: ["sneezing"] },
      { started_at: "2025-01-01T08:00:00Z", symptoms: ["sneezing"] },
    ];
    expect(weeklyCounts(eps, now, 3).map((w) => w.count)).toEqual([0, 1, 2]);
    expect(weeklyCounts(eps, now, 3, "sneezing").map((w) => w.count)).toEqual([
      0, 1, 1,
    ]);
    expect(weeklyCounts(eps, now, 3)[2]?.weekStart).toBe(
      "2026-04-13T00:00:00.000Z",
    );
  });

  it("orders symptoms by frequency", () => {
    expect(
      topSymptoms([
        { symptoms: ["cough", "sneezing"] },
        { symptoms: ["sneezing"] },
        { symptoms: ["itchy_eyes"] },
      ]),
    ).toEqual(["sneezing", "cough", "itchy_eyes"]);
  });

  it("mean severity per context level; missing data is counted, not guessed", () => {
    const r = severityByContext(
      [
        { severity: 3, context: ctx(400, 85) },
        { severity: 2, context: ctx(150, 85) },
        { severity: 1, context: ctx(10, 40) },
        { severity: 2, context: ctx(70, null) },
        { severity: 3, context: null },
        {
          severity: 3,
          context: { status: "unavailable", reason: "provider_unavailable" },
        },
      ],
      { kind: "pollen", type: "birch" },
    );
    expect(r.levels).toEqual([
      { level: "low", episodes: 1, meanSeverity: 1 },
      { level: "medium", episodes: 1, meanSeverity: 2 },
      { level: "high", episodes: 2, meanSeverity: 2.5 },
    ]);
    expect(r.withoutData).toBe(2);
    const humidity = severityByContext(
      [
        { severity: 3, context: ctx(0, 85) },
        { severity: 2, context: ctx(0, null) },
      ],
      { kind: "humidity" },
    );
    expect(humidity.levels.find((l) => l.level === "high")?.episodes).toBe(1);
    expect(humidity.withoutData).toBe(1);
  });
});
