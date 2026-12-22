import { AIR_VARS, WEATHER_VARS } from "providers";
import { describe, expect, it } from "vitest";
import { content, withBase } from "./content.js";
import site from "./site.json" with { type: "json" };

describe("landing copy", () => {
  it("fills in the app's name from site.json", () => {
    expect(JSON.stringify(content("de"))).not.toContain("{{");
    expect(content("en").title).toContain(site.name);
  });

  // AAI-057: the map must not claim more or fewer readings than the app fetches.
  it.each(["en", "de"] as const)("%s names the readings we fetch", (lang) => {
    const air = AIR_VARS.split(",");
    const weather = WEATHER_VARS.split(",").length;
    const pollen = air.filter((v) => v.endsWith("_pollen")).length;
    const quality = air.length - pollen;
    const total = String(pollen + weather + quality);
    const { visual, context } = content(lang);
    expect(context.lead).toContain(` ${total} `);
    expect(visual.map.added).toContain(`${total} `);
    const counts = [
      visual.map.pollenCount,
      visual.map.weatherCount,
      visual.map.airCount,
    ].map((s) => Number.parseInt(s, 10));
    expect(counts).toEqual([pollen, weather, quality]);
    // "Birch, grass, alder and 3 more" adds up to the count next to it.
    const named = [
      visual.map.pollenText,
      visual.map.weatherText,
      visual.map.airText,
    ].map((s) => {
      const [listed = "", more = "0"] = s.split(/ (?:and|und) /);
      return listed.split(",").length + Number.parseInt(more, 10);
    });
    expect(named).toEqual(counts);
  });

  it("prefixes links with the deploy base", () => {
    expect(withBase("/", "/en/")).toBe("/en/");
    expect(withBase("/AllergyAI/landing", "/en/")).toBe(
      "/AllergyAI/landing/en/",
    );
  });
});
