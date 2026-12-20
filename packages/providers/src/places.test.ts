import { describe, expect, it } from "vitest";
import { createMockPlaceSearch } from "./places.js";

describe("mock place search", () => {
  const search = createMockPlaceSearch();
  it("finds cities by name or local alias, ignoring case and accents", async () => {
    expect((await search.search("vie")).map((p) => p.id)).toEqual(["vienna"]);
    expect((await search.search("wien")).map((p) => p.id)).toEqual(["vienna"]);
    expect((await search.search("munchen")).map((p) => p.id)).toEqual([
      "munich",
    ]);
  });
  it("returns rounded centroids", async () => {
    const [graz] = await search.search("Graz");
    expect(graz?.coords).toEqual({ lat: 47.07, lon: 15.44 });
  });
  it("needs at least 2 characters", async () => {
    expect(await search.search("v")).toEqual([]);
  });
});
