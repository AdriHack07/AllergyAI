import { describe, expect, it } from "vitest";
import { roundLocation } from "./location.js";
import { RoundedLocation } from "./schemas.js";

describe("roundLocation", () => {
  it("rounds to 2 decimal places", () => {
    expect(roundLocation({ lat: 48.208176, lon: 16.373819 })).toEqual({
      lat: 48.21,
      lon: 16.37,
    });
  });

  it("handles negatives and clamps out-of-range input", () => {
    expect(roundLocation({ lat: -33.868819, lon: 151.209295 })).toEqual({
      lat: -33.87,
      lon: 151.21,
    });
    expect(roundLocation({ lat: 91, lon: -200 })).toEqual({
      lat: 90,
      lon: -180,
    });
  });

  it("always produces coordinates the storage schema accepts", () => {
    for (let i = 0; i < 200; i++) {
      const c = roundLocation({
        lat: Math.random() * 180 - 90,
        lon: Math.random() * 360 - 180,
      });
      expect(
        RoundedLocation.safeParse({ ...c, source: "gps_rounded" }).success,
      ).toBe(true);
    }
  });
});
