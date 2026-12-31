import { describe, expect, it } from "vitest";
import { createMockPlaceSearch, createOpenMeteoPlaceSearch } from "./places.js";

describe("mock place search", () => {
  const search = createMockPlaceSearch();
  it("finds cities by name or local alias, ignoring case and accents", async () => {
    expect((await search.search("vie"))?.map((p) => p.id)).toEqual(["vienna"]);
    expect((await search.search("wien"))?.map((p) => p.id)).toEqual(["vienna"]);
    expect((await search.search("munchen"))?.map((p) => p.id)).toEqual([
      "munich",
    ]);
  });
  it("returns rounded centroids", async () => {
    const [graz] = (await search.search("Graz")) ?? [];
    expect(graz?.coords).toEqual({ lat: 47.07, lon: 15.44 });
  });
  it("needs at least 2 characters", async () => {
    expect(await search.search("v")).toEqual([]);
  });
});

describe("Open-Meteo place search", () => {
  const answer = (status: number, body: unknown) => {
    const urls: string[] = [];
    return {
      urls,
      fetch: (url: string) => {
        urls.push(url);
        return Promise.resolve({ status, json: () => Promise.resolve(body) });
      },
    };
  };

  it("returns rounded places in the asked language", async () => {
    const f = answer(200, {
      results: [
        {
          id: 2761369,
          name: "Wien",
          country: "Österreich",
          latitude: 48.20849,
          longitude: 16.37208,
        },
      ],
    });
    const search = createOpenMeteoPlaceSearch({ language: "de", ...f });
    expect(await search.search(" Wien ")).toEqual([
      {
        id: "2761369",
        name: "Wien",
        country: "Österreich",
        coords: { lat: 48.21, lon: 16.37 },
      },
    ]);
    expect(f.urls[0]).toContain("name=Wien&count=6&language=de");
  });

  it("finds nothing, without a request, for short text", async () => {
    const f = answer(200, {});
    expect(await createOpenMeteoPlaceSearch(f).search("v")).toEqual([]);
    expect(f.urls).toEqual([]);
  });

  it("tells no match from a search that could not run", async () => {
    const none = answer(200, { generationtime_ms: 1 });
    expect(await createOpenMeteoPlaceSearch(none).search("Wien")).toEqual([]);
    for (const f of [
      answer(429, {}),
      answer(200, { results: "x" }),
      { fetch: () => Promise.reject(new Error("offline")) },
    ])
      expect(await createOpenMeteoPlaceSearch(f).search("Wien")).toBeNull();
  });

  it("names the state of a town, unless it is the town itself", async () => {
    const at = { country: "Austria", latitude: 47, longitude: 14 };
    const f = answer(200, {
      results: [
        { id: 1, name: "Krems", admin1: "Styria", ...at },
        { id: 2, name: "Vienna", admin1: "Vienna", ...at },
      ],
    });
    const places = await createOpenMeteoPlaceSearch(f).search("kr");
    expect(places?.map((p) => p.region)).toEqual(["Styria", undefined]);
  });
});
