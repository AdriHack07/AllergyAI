import { roundLocation, type RoundedCoords } from "core";
import { z } from "zod";
import { MOCK_CITY_FIXTURES } from "./mock.js";

export interface Place {
  id: string;
  name: string;
  /** State or province, to tell towns with the same name apart. */
  region?: string;
  country: string;
  /** Place centroid, already rounded to 2 dp. */
  coords: RoundedCoords;
}

/** Manual location fallback (AAI-015): city search. See createOpenMeteoPlaceSearch. */
export interface PlaceSearch {
  /** Null when the search could not run (no connection, service down). */
  search(query: string): Promise<Place[] | null>;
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

const GeocodingBody = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
      }),
    )
    .optional(),
});

export interface OpenMeteoPlaceSearchOptions {
  /** Language of the place names, e.g. "de". */
  language?: string;
  /** Commercial plan key; switches to the customer endpoint. Server-side only. */
  apiKey?: string | null;
  fetch?: (
    url: string,
    init: { signal: AbortSignal },
  ) => Promise<{ status: number; json(): Promise<unknown> }>;
  timeoutMs?: number;
}

/**
 * City search with Open-Meteo Geocoding. Only the typed text is sent.
 */
export function createOpenMeteoPlaceSearch(
  options: OpenMeteoPlaceSearchOptions = {},
): PlaceSearch {
  const { language = "en", apiKey = null, timeoutMs = 8000 } = options;
  const doFetch = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  return {
    async search(query) {
      const name = query.trim();
      if (name.length < 2) return [];
      const params = new URLSearchParams({
        name,
        count: "6",
        language,
        format: "json",
      });
      if (apiKey) params.set("apikey", apiKey);
      const url = `https://${apiKey ? "customer-" : ""}geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
      try {
        const response = await doFetch(url, { signal: controller.signal });
        if (response.status !== 200) return null;
        const body = GeocodingBody.safeParse(await response.json());
        if (!body.success) return null;
        return (body.data.results ?? []).map((r) => ({
          id: String(r.id),
          name: r.name,
          // Vienna in Vienna says nothing new.
          ...(r.admin1 && r.admin1 !== r.name ? { region: r.admin1 } : {}),
          country: r.country ?? "",
          coords: roundLocation({ lat: r.latitude, lon: r.longitude }),
        }));
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
