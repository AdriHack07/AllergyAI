import { describe, expect, it } from "vitest";
import { content } from "./content.js";
import calendar from "./data/pollen-calendar.json" with { type: "json" };
import { PLANTS, levels, mainSeason, monthNames } from "./pollen-year.js";

describe("pollen calendar (AAI-062)", () => {
  it("has 6 plants, 12 months each, levels 0 to 3 and cited sources", () => {
    expect(PLANTS).toHaveLength(6);
    for (const plant of PLANTS) {
      expect(levels(plant)).toHaveLength(12);
      for (const l of levels(plant)) expect([0, 1, 2, 3]).toContain(l);
    }
    expect(calendar.source.length).toBeGreaterThan(0);
    for (const s of calendar.source) expect(s.url).toMatch(/^https:\/\//);
  });
  it("gives the main season for the field guide", () => {
    expect(mainSeason("birch")).toEqual([2, 3]);
    expect(mainSeason("grass")).toEqual([4, 6]);
  });
  it("has month and plant names in both languages", () => {
    expect(monthNames("en")[0]).toBe("January");
    expect(monthNames("de")[2]).toBe("März");
    for (const lang of ["en", "de"] as const)
      expect(Object.keys(content(lang).year.plants)).toEqual(PLANTS);
  });
});
