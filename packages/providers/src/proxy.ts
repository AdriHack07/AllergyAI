/**
 * Client for our own weather function (AAI-140, DECISIONS D60). It keeps the Open-Meteo key
 * out of the app. Requests are POSTs, so coordinates and city names stay out of URLs, which
 * the hosting platform logs.
 */
import {
  ContextSnapshot,
  DayRecord,
  err,
  ok,
  roundLocation,
  type Result,
} from "core";
import { z } from "zod";
import { OPEN_METEO_ATTRIBUTION } from "./open-meteo.js";
import type { Place, PlaceSearch } from "./places.js";
import { validateDaysRequest, validateRequest } from "./request.js";
import type { ProviderError, WeatherProvider } from "./types.js";

const ContextBody = z.object({ context: ContextSnapshot });
const DaysBody = z.object({ days: z.array(DayRecord) });
const PlacesBody = z.object({
  places: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      country: z.string(),
      coords: z.object({
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
      }),
    }),
  ),
});

export interface ProxyOptions {
  /** Address of the weather function. */
  url: string;
  fetch?: (
    url: string,
    init: {
      method: "POST";
      headers: Record<string, string>;
      body: string;
      signal: AbortSignal;
    },
  ) => Promise<{ status: number; json(): Promise<unknown> }>;
  timeoutMs?: number;
}

function createPost(options: ProxyOptions) {
  const doFetch = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  return async (body: unknown): Promise<Result<unknown, ProviderError>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, options.timeoutMs ?? 8000);
    try {
      const response = await doFetch(options.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (response.status === 429)
        return err({ kind: "rate_limited", retryAfterSeconds: null });
      if (response.status !== 200)
        return err({ kind: "server_error", status: response.status });
      return ok(await response.json());
    } catch {
      return err(
        controller.signal.aborted
          ? { kind: "timeout" }
          : { kind: "server_error", status: 0 },
      );
    } finally {
      clearTimeout(timer);
    }
  };
}

/** Start of the UTC hour: the values are hourly, so the exact minute never leaves the phone. */
const hourOf = (at: string): string =>
  `${new Date(at).toISOString().slice(0, 13)}:00:00.000Z`;

export function createProxyProvider(options: ProxyOptions): WeatherProvider {
  const post = createPost(options);
  return {
    name: "open-meteo",
    attribution: OPEN_METEO_ATTRIBUTION,
    async getDays(request) {
      const invalid = validateDaysRequest(request);
      if (invalid) return err(invalid);
      const { lat, lon, from, to, timezone } = request;
      const reply = await post({ kind: "days", lat, lon, from, to, timezone });
      if (!reply.ok) return reply;
      const body = DaysBody.safeParse(reply.value);
      return body.success
        ? ok(body.data.days)
        : err({ kind: "malformed_response" });
    },
    async getContext(request) {
      const invalid = validateRequest(request);
      if (invalid) return err(invalid);
      const reply = await post({
        kind: "context",
        lat: request.lat,
        lon: request.lon,
        at: hourOf(request.at),
      });
      if (!reply.ok) return reply;
      const body = ContextBody.safeParse(reply.value);
      return body.success
        ? ok(body.data.context)
        : err({ kind: "malformed_response" });
    },
  };
}

/** City search through the weather function. Any failure reads as "nothing found". */
export function createProxyPlaceSearch(
  options: ProxyOptions & { language?: string },
): PlaceSearch {
  const post = createPost(options);
  const language = options.language?.startsWith("de") ? "de" : "en";
  return {
    async search(query): Promise<Place[]> {
      const name = query.trim();
      if (name.length < 2) return [];
      const reply = await post({
        kind: "places",
        query: name.slice(0, 80),
        language,
      });
      const body = PlacesBody.safeParse(reply.ok ? reply.value : null);
      return body.success
        ? body.data.places.map((p) => ({
            ...p,
            coords: roundLocation(p.coords),
          }))
        : [];
    },
  };
}
