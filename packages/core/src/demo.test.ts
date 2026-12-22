import { describe, expect, it } from "vitest";
import { demoCheckIns, demoEpisodes } from "./demo.js";
import { detectRedFlags } from "./redflags.js";
import { CheckIn, Episode } from "./schemas.js";

describe("demo episodes (AAI-034)", () => {
  const end = new Date("2026-05-15T12:00:00Z");
  const eps = demoEpisodes(end);

  it("30 valid episodes, deterministic, unique keys, within 60 days before end", () => {
    expect(eps).toHaveLength(30);
    expect(demoEpisodes(end)).toEqual(eps);
    expect(new Set(eps.map((e) => e.demo_key)).size).toBe(30);
    for (const e of eps) {
      const { demo_key, ...rest } = e;
      expect(Episode.parse({ ...rest, id: demo_key })).toBeTruthy();
      const t = Date.parse(e.started_at);
      expect(t).toBeLessThanOrEqual(end.getTime());
      expect(t).toBeGreaterThanOrEqual(end.getTime() - 61 * 86_400_000);
    }
  });

  it("has 12 fine days, none of them on a day with an episode", () => {
    const fine = demoCheckIns(end);
    expect(fine).toHaveLength(12);
    const days = fine.map((c) => c.checked_at.slice(0, 10));
    expect(new Set(days).size).toBe(12);
    const sick = new Set(eps.map((e) => e.started_at.slice(0, 10)));
    for (const [i, c] of fine.entries()) {
      expect(CheckIn.parse({ ...c, id: String(i) })).toBeTruthy();
      expect(sick.has(c.checked_at.slice(0, 10))).toBe(false);
      expect(Date.parse(c.checked_at)).toBeLessThan(end.getTime());
    }
  });

  it("never lies in the future, whatever the time of day", () => {
    for (const h of [0, 3, 9, 23]) {
      const at = new Date(Date.UTC(2026, 11, 15, h));
      for (const e of demoEpisodes(at))
        expect(Date.parse(e.started_at)).toBeLessThanOrEqual(at.getTime());
    }
  });

  it("contains no red flags (demo data must never trigger the emergency message)", () => {
    for (const e of eps) {
      expect(
        detectRedFlags({
          symptoms: e.symptoms,
          severity: e.severity,
          onset_to_peak_minutes: e.onset_to_peak_minutes,
          notes: e.notes,
        }).red_flag,
      ).toBe(false);
    }
  });

  it("looks like a birch season: high birch in the middle, low at the edges", () => {
    const birch = eps.map((e) =>
      e.context?.status === "ok" ? (e.context.pollen_grains_m3?.birch ?? 0) : 0,
    );
    const middle = birch.slice(10, 20).reduce((a, b) => a + b, 0) / 10;
    const edges =
      [...birch.slice(0, 4), ...birch.slice(-4)].reduce((a, b) => a + b, 0) / 8;
    expect(middle).toBeGreaterThan(edges * 2);
  });
});
