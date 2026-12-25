/**
 * Weather, pollen and city search for the app (AAI-140, DECISIONS D60). Adds the paid
 * Open-Meteo key on the server. Plain TypeScript like the other functions (D22).
 *
 * The app has no sign-in, so this is open to anyone: fixed parameters, a time window, a limit
 * per network address and a daily limit on calls to Open-Meteo.
 * Never log the request body, the address or the headers here.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { IanaTimezone, isRoundedDegree, roundLocation } from "core";
import {
  createOpenMeteoPlaceSearch,
  createOpenMeteoProvider,
  type ContextCache,
} from "providers";
import { z } from "zod";
import { json } from "../_shared/http";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The Forecast API reaches back 92 days; older days need a dearer Open-Meteo plan. */
export const MAX_AGE_MS = 90 * 24 * HOUR_MS;
export const MAX_BODY_CHARS = 500;
/** Many phones can share one address (mobile networks), and each app start may ask 20 times. */
export const MAX_PER_ADDRESS_PER_HOUR = 300;
/**
 * Open-Meteo's Standard plan has 1,000,000 calls a month. One entry costs two. A range of more
 * than two weeks counts as several calls, about 18 for 90 days, so those have their own limit.
 */
export const MAX_UPSTREAM_PER_DAY = 14_000;
export const MAX_LONG_RANGES_PER_DAY = 1_000;
const LONG_RANGE_DAYS = 14;
/** Shorter than the app's own 4 s, so the app gets an answer instead of a timeout. */
const UPSTREAM_TIMEOUT_MS = 3_000;

const degree = (limit: number) =>
  z.number().min(-limit).max(limit).refine(isRoundedDegree);
const Body = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("context"),
    lat: degree(90),
    lon: degree(180),
    at: z.iso.datetime(),
  }),
  // Whole days at home for the paid analysis (AAI-151).
  z.strictObject({
    kind: z.literal("days"),
    lat: degree(90),
    lon: degree(180),
    from: z.iso.date(),
    to: z.iso.date(),
    timezone: IanaTimezone.max(64),
  }),
  z.strictObject({
    kind: z.literal("places"),
    query: z.string().trim().min(2).max(80),
    language: z.enum(["en", "de"]),
  }),
]);

/** Counts one use of `bucket`; false when the limit is reached or can't be checked. */
export type TakeQuota = (
  bucket: string,
  max: number,
  ttlSeconds: number,
) => Promise<boolean>;

export function createQuota(admin: SupabaseClient): TakeQuota {
  return async (bucket, max, ttlSeconds) => {
    const response = await admin.rpc("take_quota", {
      p_bucket: bucket,
      p_max: max,
      p_ttl_seconds: ttlSeconds,
    });
    return !response.error && response.data === true;
  };
}

/** The caller's network: an IPv4 address, or the /64 that one IPv6 customer gets. */
export function networkOf(address: string): string {
  const ip = address.trim().toLowerCase();
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head = "", tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array<string>(Math.max(0, zeros)).fill("0"), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/** The address is stored only as a keyed hash that changes every hour. */
async function addressBucket(
  secret: string,
  address: string,
  hour: string,
): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    text.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    text.encode(`${hour}|${networkOf(address)}`),
  );
  return `a:${Array.from(new Uint8Array(mac).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export interface WeatherDeps {
  takeQuota: TakeQuota;
  cache: ContextCache;
  /** Without a key the free, non-commercial endpoints are used (development only). */
  apiKey: string | null;
  /** Keys the address hash. */
  hashSecret: string;
  /** The caller's network address, or null if the platform gave none. */
  addressOf: (request: Request) => string | null;
  fetch?: typeof fetch;
  now?: () => number;
}

export function createWeatherHandler(
  deps: WeatherDeps,
): (request: Request) => Promise<Response> {
  const { takeQuota, cache, apiKey, hashSecret, addressOf } = deps;
  const now = deps.now ?? Date.now;
  const doFetch = deps.fetch ?? ((url, init) => globalThis.fetch(url, init));

  const dayQuota = (name: string, max: number) =>
    takeQuota(
      `${name}:${new Date(now()).toISOString().slice(0, 10)}`,
      max,
      24 * 3600,
    );
  /** Every call to Open-Meteo counts against the daily limit, so the bill can't run away. */
  const upstream = async (url: string, init: { signal: AbortSignal }) => {
    return (await dayQuota("u", MAX_UPSTREAM_PER_DAY))
      ? doFetch(url, init)
      : new Response(null, { status: 429 });
  };
  const provider = createOpenMeteoProvider({
    apiKey,
    cache,
    fetch: upstream,
    now,
    forecastMaxAgeMs: MAX_AGE_MS + 24 * HOUR_MS,
    timeoutMs: UPSTREAM_TIMEOUT_MS,
    maxTries: 1,
  });

  return async (request) => {
    if (request.method !== "POST")
      return json(405, { error: "method_not_allowed" });
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_CHARS)
      return json(413, { error: "too_large" });
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return json(413, { error: "too_large" });
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return json(400, { error: "bad_request" });
    }
    const body = Body.safeParse(raw);
    if (!body.success) return json(400, { error: "bad_request" });

    const hour = new Date(now()).toISOString().slice(0, 13);
    const bucket = await addressBucket(
      hashSecret,
      addressOf(request) ?? "unknown",
      hour,
    );
    if (!(await takeQuota(bucket, MAX_PER_ADDRESS_PER_HOUR, 3600)))
      return json(429, { error: "rate_limited" });

    if (body.data.kind === "places") {
      const search = createOpenMeteoPlaceSearch({
        apiKey,
        language: body.data.language,
        fetch: upstream,
        timeoutMs: UPSTREAM_TIMEOUT_MS,
      });
      return json(200, { places: await search.search(body.data.query) });
    }

    if (body.data.kind === "days") {
      const { lat, lon, from, to, timezone } = body.data;
      const start = Date.parse(from);
      const end = Date.parse(to);
      if (start > end || end > now() + DAY_MS || start < now() - 92 * DAY_MS)
        return json(422, { error: "time_out_of_range" });
      const long = (end - start) / DAY_MS >= LONG_RANGE_DAYS;
      if (long && !(await dayQuota("l", MAX_LONG_RANGES_PER_DAY)))
        return json(429, { error: "rate_limited" });
      const days = await provider.getDays?.({
        ...roundLocation({ lat, lon }),
        from,
        to,
        timezone,
      });
      if (days?.ok) return json(200, { days: days.value });
      return days?.error.kind === "rate_limited"
        ? json(429, { error: "rate_limited" })
        : json(502, { error: "weather_unavailable" });
    }

    const { lat, lon, at } = body.data;
    const ageMs = now() - Date.parse(at);
    if (ageMs > MAX_AGE_MS || ageMs < -HOUR_MS)
      return json(422, { error: "time_out_of_range" });
    const context = await provider.getContext({
      ...roundLocation({ lat, lon }),
      at,
      variables: ["weather", "pollen", "air_quality"],
    });
    if (context.ok) return json(200, { context: context.value });
    return context.error.kind === "rate_limited"
      ? json(429, { error: "rate_limited" })
      : json(502, { error: "weather_unavailable" });
  };
}
