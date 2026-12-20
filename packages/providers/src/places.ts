import { roundLocation, type RoundedCoords } from "core";
import { MOCK_CITY_FIXTURES } from "./mock.js";

export interface Place {
  id: string;
  name: string;
  country: string;
  /** Place centroid, already rounded to 2 dp. */
  coords: RoundedCoords;
}

/** Manual location fallback (AAI-015): city search. The real one uses Open-Meteo Geocoding (AAI-007). */
export interface PlaceSearch {
  search(query: string): Promise<Place[]>;
}

const fold = (s: string): string =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();

/** Fixture-backed place search for the demo preview and tests (DECISIONS D13). */
export function createMockPlaceSearch(): PlaceSearch {
  return {
    search(query) {
      const q = fold(query);
      if (q.length < 2) return Promise.resolve([]);
      const places = MOCK_CITY_FIXTURES.filter((c) =>
        [c.name, ...c.aliases].some((n) => fold(n).startsWith(q)),
      ).map((c) => ({
        id: c.id,
        name: c.name,
        country: c.country,
        coords: roundLocation(c),
      }));
      return Promise.resolve(places);
    },
  };
}
