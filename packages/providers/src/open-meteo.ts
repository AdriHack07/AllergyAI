/**
 * Open-Meteo adapter (AAI-007, DECISIONS D5).
 * Forecast API for recent episodes (2 days, or `forecastMaxAgeMs`), Archive API for older ones, Air Quality
 * API for pollen (Europe only, CAMS), PM2.5, PM10 and the European AQI.
 * Coordinates must be rounded to 2 dp before any request; every response is validated
 * with zod; failures are values (ProviderError), never thrown.
 */
import {
  ContextSnapshot,
  DayRecord,
  type DayValues,
  err,
  ok,
  POLLEN_TYPES,
  type Result,
  type RoundedCoords,
} from "core";
import { z } from "zod";
import { cacheKey, type ContextCache } from "./cache.js";
import { validateDaysRequest, validateRequest } from "./request.js";
import type { ProviderError, WeatherProvider } from "./types.js";

export const OPEN_METEO_PROVIDER_VERSION = "open-meteo-1";
export const OPEN_METEO_ATTRIBUTION =
  "Weather data by Open-Meteo.com (CC BY 4.0); air quality and pollen: CAMS European air quality forecast (Copernicus)";

const FORECAST_MAX_AGE_MS = 2 * 24 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;

type FetchLike = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export interface OpenMeteoOptions {
  /** Commercial plan key (OPEN_METEO_API_KEY); switches to the customer endpoints. */
  apiKey?: string | null;
  fetch?: FetchLike;
  cache?: ContextCache | null;
  /** Entries older than this use the Archive API. The Forecast API reaches back 92 days. */
  forecastMaxAgeMs?: number;
  timeoutMs?: number;
  maxTries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const nums = z.array(z.number().nullable());
const WeatherBody = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: nums,
    relative_humidity_2m: nums,
    wind_speed_10m: nums,
    precipitation: nums,
    surface_pressure: nums,
  }),
});
const AirBody = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    pm10: nums,
    pm2_5: nums,
    european_aqi: nums,
    // Optional: an air reading must not fail for want of one value.
    ozone: nums.optional(),
    alder_pollen: nums,
    birch_pollen: nums,
    grass_pollen: nums,
    mugwort_pollen: nums,
    olive_pollen: nums,
    ragweed_pollen: nums,
  }),
});

/** The hourly values fetched for every entry. The landing page counts them (AAI-057). */
export const WEATHER_VARS =
  "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,surface_pressure";
export const AIR_VARS = [
  "pm10",
  "pm2_5",
  "european_aqi",
  "ozone",
  ...POLLEN_TYPES.map((p) => `${p}_pollen`),
].join(",");

function endpoints(apiKey: string | null) {
  const prefix = apiKey ? "customer-" : "";
  return {
    forecast: `https://${prefix}api.open-meteo.com/v1/forecast`,
    archive: `https://${prefix}archive-api.open-meteo.com/v1/archive`,
    air: `https://${prefix}air-quality-api.open-meteo.com/v1/air-quality`,
  };
}

interface Span {
  from: string;
  to: string;
  timezone: string;
}

/** Builds a request URL. Coordinates are written with at most 2 decimals. */
export function buildUrl(
  base: string,
  place: RoundedCoords,
  hourly: string,
  apiKey: string | null,
  span: Span,
): string {
  const params = new URLSearchParams({
    latitude: place.lat.toFixed(2),
    longitude: place.lon.toFixed(2),
    hourly,
    start_date: span.from,
    end_date: span.to,
    timezone: span.timezone,
    wind_speed_unit: "kmh",
  });
  if (apiKey) params.set("apikey", apiKey);
  return `${base}?${params.toString()}`;
}

type Weather = z.infer<typeof WeatherBody>["hourly"];
type Air = z.infer<typeof AirBody>["hourly"];

/** Fewer known hours than this don't describe a day. */
const MIN_HOURS = 18;

/** Sums up the hours of one date ("YYYY-MM-DD", in the time zone of the request). */
export function summariseDay(
  date: string,
  weather: Weather | null,
  air: Air | null,
): DayValues {
  const over = (
    times: readonly string[] | undefined,
    values: readonly (number | null)[] | undefined,
    sum: (known: number[]) => number,
  ): number | null => {
    const known = (values ?? []).filter(
      (v, i): v is number => v !== null && (times?.[i] ?? "").startsWith(date),
    );
    return known.length < MIN_HOURS ? null : sum(known);
  };
  const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const average = (xs: number[]) => total(xs) / xs.length;
  const highest = (xs: number[]) => Math.max(...xs);
  const w = weather?.time;
  const a = air?.time;
  const pollen = POLLEN_TYPES.map((p) =>
    over(a, air?.[`${p}_pollen`], average),
  );
  const [alder, birch, grass, mugwort, olive, ragweed] = pollen.map(
    (v) => v ?? 0,
  );
  return {
    temperature_mean_c: over(w, weather?.temperature_2m, average),
    temperature_max_c: over(w, weather?.temperature_2m, highest),
    humidity_mean_pct: over(w, weather?.relative_humidity_2m, average),
    wind_max_kmh: over(w, weather?.wind_speed_10m, highest),
    precipitation_sum_mm: over(w, weather?.precipitation, total),
    european_aqi_max: over(a, air?.european_aqi, highest),
    pm2_5_mean_ugm3: over(a, air?.pm2_5, average),
    ozone_max_ugm3: over(a, air?.ozone, highest),
    pollen_mean_grains_m3: pollen.some((v) => v === null)
      ? null
      : {
          alder: alder ?? 0,
          birch: birch ?? 0,
          grass: grass ?? 0,
          mugwort: mugwort ?? 0,
          olive: olive ?? 0,
          ragweed: ragweed ?? 0,
        },
  };
}

/** Index of the hourly slot for `at` (UTC hour), or -1. */
function hourIndex(times: readonly string[], at: string): number {
  const hour = new Date(at).toISOString().slice(0, 13);
  return times.findIndex((t) => t.startsWith(hour));
}

const pick = (values: readonly (number | null)[], i: number): number | null =>
  values[i] ?? null;

export function createOpenMeteoProvider(
  options: OpenMeteoOptions = {},
): WeatherProvider {
  const apiKey = options.apiKey ?? null;
  const doFetch: FetchLike =
    options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const cache = options.cache ?? null;
  const forecastMaxAgeMs = options.forecastMaxAgeMs ?? FORECAST_MAX_AGE_MS;
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxTries = options.maxTries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  const urls = endpoints(apiKey);

  /** GET with timeout and retry on 429/5xx (max `maxTries`, exponential backoff, honours Retry-After). */
  async function getJson(url: string): Promise<Result<unknown, ProviderError>> {
    let last: ProviderError = { kind: "server_error", status: 0 };
    for (let attempt = 1; attempt <= maxTries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
      let res: Awaited<ReturnType<FetchLike>>;
      try {
        res = await doFetch(url, { signal: controller.signal });
      } catch {
        clearTimeout(timer);
        last = controller.signal.aborted
          ? { kind: "timeout" }
          : { kind: "server_error", status: 0 };
        if (attempt < maxTries) await sleep(baseDelayMs * 2 ** (attempt - 1));
        continue;
      }
      clearTimeout(timer);
      if (res.status === 200) {
        try {
          return ok(await res.json());
        } catch {
          return err({ kind: "malformed_response" });
        }
      }
      const retryAfter = Number(res.headers.get("retry-after"));
      const retryAfterSeconds =
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
      if (res.status === 429)
        last = { kind: "rate_limited", retryAfterSeconds };
      else if (res.status >= 500)
        last = { kind: "server_error", status: res.status };
      else return err({ kind: "server_error", status: res.status });
      if (attempt < maxTries)
        await sleep(
          retryAfterSeconds !== null
            ? retryAfterSeconds * 1000
            : baseDelayMs * 2 ** (attempt - 1),
        );
    }
    return err(last);
  }

  return {
    name: "open-meteo",
    attribution: OPEN_METEO_ATTRIBUTION,
    async getDays(request) {
      const invalid = validateDaysRequest(request);
      if (invalid) return err(invalid);
      // The forecast API also keeps the last three months, without the archive's delay.
      const [weatherRaw, airRaw] = await Promise.all([
        getJson(
          buildUrl(urls.forecast, request, WEATHER_VARS, apiKey, request),
        ),
        getJson(buildUrl(urls.air, request, AIR_VARS, apiKey, request)),
      ]);
      // Days are kept for good, so half an answer is worth asking for again.
      if (!weatherRaw.ok) return weatherRaw;
      if (!airRaw.ok) return airRaw;
      const weather = WeatherBody.safeParse(weatherRaw.value);
      const air = AirBody.safeParse(airRaw.value);
      if (!weather.success || !air.success)
        return err({ kind: "malformed_response" });
      const dates = [
        ...new Set(weather.data.hourly.time.map((t) => t.slice(0, 10))),
      ].filter((d) => d >= request.from && d <= request.to);
      const days = z.array(DayRecord).safeParse(
        dates.map((date) => ({
          date,
          values: summariseDay(date, weather.data.hourly, air.data.hourly),
        })),
      );
      return days.success ? ok(days.data) : err({ kind: "malformed_response" });
    },
    async getContext(request) {
      const invalid = validateRequest(request);
      if (invalid) return err(invalid);
      const key = cacheKey(request);
      const cached = cache ? await cache.get(key) : null;
      if (cached) return ok(cached);

      const ageMs = now() - Date.parse(request.at);
      const isArchive = ageMs > forecastMaxAgeMs;
      const day = new Date(request.at).toISOString().slice(0, 10);
      const span = { from: day, to: day, timezone: "GMT" };
      const weatherUrl = buildUrl(
        isArchive ? urls.archive : urls.forecast,
        request,
        WEATHER_VARS,
        apiKey,
        span,
      );
      const airUrl = buildUrl(urls.air, request, AIR_VARS, apiKey, span);

      const [weatherRaw, airRaw] = await Promise.all([
        getJson(weatherUrl),
        getJson(airUrl),
      ]);
      if (!weatherRaw.ok) return weatherRaw;
      const weather = WeatherBody.safeParse(weatherRaw.value);
      if (!weather.success) return err({ kind: "malformed_response" });
      const wi = hourIndex(weather.data.hourly.time, request.at);
      if (wi === -1) return err({ kind: "malformed_response" });
      const w = weather.data.hourly;

      // Air quality failing still leaves useful weather; record it as missing, never guess.
      const air = airRaw.ok ? AirBody.safeParse(airRaw.value) : null;
      const a = air?.success ? air.data.hourly : null;
      const ai = a ? hourIndex(a.time, request.at) : -1;
      const pollenValues =
        a && ai !== -1
          ? POLLEN_TYPES.map((p) => pick(a[`${p}_pollen`], ai))
          : null;
      const pollen = pollenValues?.every((v) => v !== null)
        ? Object.fromEntries(
            POLLEN_TYPES.map((p, i) => [p, pollenValues[i] ?? 0]),
          )
        : null;
      const pollenCovered = pollen !== null;

      const snapshot = ContextSnapshot.safeParse({
        status: "ok",
        temperature_c: pick(w.temperature_2m, wi),
        humidity_pct: pick(w.relative_humidity_2m, wi),
        wind_kmh: pick(w.wind_speed_10m, wi),
        precipitation_mm: pick(w.precipitation, wi),
        pressure_hpa: pick(w.surface_pressure, wi),
        pollen_grains_m3: pollen,
        pollen_status: pollenCovered
          ? "ok"
          : a && ai !== -1
            ? "out_of_coverage"
            : "unavailable",
        european_aqi: a && ai !== -1 ? pick(a.european_aqi, ai) : null,
        pm2_5_ugm3: a && ai !== -1 ? pick(a.pm2_5, ai) : null,
        pm10_ugm3: a && ai !== -1 ? pick(a.pm10, ai) : null,
        day: summariseDay(day, w, a),
        source: isArchive ? "open-meteo-archive" : "open-meteo-forecast",
        attribution: OPEN_METEO_ATTRIBUTION,
        fetched_at: new Date(now()).toISOString(),
        provider_version: OPEN_METEO_PROVIDER_VERSION,
      });
      if (!snapshot.success) return err({ kind: "malformed_response" });
      if (cache)
        await cache.set(key, snapshot.data, isArchive ? null : HOUR_MS);
      return ok(snapshot.data);
    },
  };
}
