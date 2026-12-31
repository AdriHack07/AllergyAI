import { readFileSync } from "node:fs";
import { createMemoryCache } from "providers";
import { describe, expect, it } from "vitest";
import {
  createWeatherHandler,
  MAX_LONG_RANGES_PER_DAY,
  MAX_PER_ADDRESS_PER_HOUR,
  MAX_UPSTREAM_PER_DAY,
  networkOf,
  type WeatherDeps,
} from "./service";

const NOW = Date.parse("2026-04-14T09:00:00Z");
const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(
        `../../../fixtures/providers/open-meteo/${name}.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
/** The recorded answer for each Open-Meteo host. */
function recorded(hostname: string): unknown {
  switch (hostname) {
    case "customer-api.open-meteo.com":
      return fixture("forecast-vienna-2026-04-14");
    case "customer-air-quality-api.open-meteo.com":
      return fixture("air-quality-vienna-2026-04-14");
    case "customer-geocoding-api.open-meteo.com":
      return fixture("geocoding-vienna");
    default:
      return null;
  }
}
const CONTEXT = {
  kind: "context",
  lat: 48.21,
  lon: 16.37,
  at: "2026-04-14T07:00:00.000Z",
};

function setup(overrides: Partial<WeatherDeps> = {}) {
  const calls: URL[] = [];
  const counts = new Map<string, number>();
  const handler = createWeatherHandler({
    takeQuota: (bucket, max) => {
      const n = (counts.get(bucket) ?? 0) + 1;
      counts.set(bucket, n);
      return Promise.resolve(n <= max);
    },
    cache: createMemoryCache(() => NOW),
    apiKey: "secret-key",
    hashSecret: "hash-secret",
    addressOf: () => "203.0.113.7",
    fetch: (input) => {
      const url = new URL(input as string);
      calls.push(url);
      const body = recorded(url.hostname);
      return Promise.resolve(
        body ? Response.json(body) : new Response(null, { status: 500 }),
      );
    },
    now: () => NOW,
    ...overrides,
  });
  const post = (body: unknown) =>
    handler(
      new Request("https://example.test/weather", {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  return { handler, post, calls, counts };
}

describe("weather function", () => {
  it("returns the values, uses the key only towards Open-Meteo and answers repeats from the cache", async () => {
    const { post, calls } = setup();
    const first = await post(CONTEXT);
    const text = await first.text();
    expect(first.status).toBe(200);
    expect(JSON.parse(text)).toMatchObject({
      context: { status: "ok", pollen_status: "ok" },
    });
    expect(text).not.toContain("secret-key");
    expect(calls).toHaveLength(2);
    expect(calls.every((u) => u.searchParams.get("apikey"))).toBe(true);
    expect((await post(CONTEXT)).status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it("finds cities", async () => {
    const { post, calls } = setup();
    const response = await post({
      kind: "places",
      query: "Vienna",
      language: "en",
    });
    const body = (await response.json()) as { places: unknown[] };
    expect(body.places[0]).toMatchObject({
      name: "Vienna",
      coords: { lat: 48.21, lon: 16.37 },
    });
    expect(calls[0]?.hostname).toBe("customer-geocoding-api.open-meteo.com");
  });

  it.each([
    ["exact coordinates", { ...CONTEXT, lat: 48.208176 }],
    ["coordinates off the map", { ...CONTEXT, lat: 91 }],
    ["an extra field", { ...CONTEXT, notes: "sneezing" }],
    ["another kind", { ...CONTEXT, kind: "raw" }],
    ["an unknown language", { kind: "places", query: "Wien", language: "fr" }],
    ["a one-letter query", { kind: "places", query: " W ", language: "de" }],
    ["no JSON", "{"],
  ])("refuses %s", async (_, body) => {
    const { post, calls } = setup();
    expect((await post(body)).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("refuses other methods, large bodies and times out of range", async () => {
    const { handler, post } = setup();
    const get = await handler(new Request("https://example.test/weather"));
    expect(get.status).toBe(405);
    expect((await post("x".repeat(501))).status).toBe(413);
    for (const at of ["2026-01-01T00:00:00Z", "2026-04-14T11:00:00Z"])
      expect((await post({ ...CONTEXT, at })).status).toBe(422);
  });

  it("asks the Forecast API, not the Archive API, for the last 90 days", async () => {
    const { post, calls } = setup();
    await post({ ...CONTEXT, at: "2026-01-15T00:00:00Z" });
    expect(calls.map((u) => u.hostname)).toContain(
      "customer-api.open-meteo.com",
    );
    expect(calls.some((u) => u.hostname.includes("archive"))).toBe(false);
  });

  describe("whole days", () => {
    const DAYS = {
      kind: "days",
      lat: 48.21,
      lon: 16.37,
      from: "2026-04-14",
      to: "2026-04-14",
      timezone: "Europe/Vienna",
    };

    it("sums them up and stores nothing", async () => {
      const stored: string[] = [];
      const cache = createMemoryCache(() => NOW);
      const { post, calls } = setup({
        cache: {
          get: (key) => cache.get(key),
          set: (key) => {
            stored.push(key);
            return Promise.resolve();
          },
        },
      });
      const response = await post(DAYS);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        days: [{ date: "2026-04-14" }],
      });
      expect(calls).toHaveLength(2);
      expect(stored).toEqual([]);
    });

    it.each([
      [400, { ...DAYS, timezone: "Mars/Base" }],
      [400, { ...DAYS, lat: 48.208176 }],
      [422, { ...DAYS, from: "2026-04-15" }],
      [422, { ...DAYS, to: "2026-04-20" }],
      [422, { ...DAYS, from: "2026-01-01" }],
    ])("answers %i to %o", async (status, body) => {
      const { post, calls } = setup();
      expect((await post(body)).status).toBe(status);
      expect(calls).toEqual([]);
    });

    it("has its own limit for long ranges", async () => {
      const { post, counts } = setup();
      counts.set("l:2026-04-14", MAX_LONG_RANGES_PER_DAY);
      expect((await post({ ...DAYS, from: "2026-02-01" })).status).toBe(429);
      expect((await post(DAYS)).status).toBe(200);
    });
  });

  it("limits each address without storing it", async () => {
    const { post, counts } = setup();
    await post(CONTEXT);
    const bucket = [...counts.keys()].find((k) => k.startsWith("a:"));
    expect(bucket).toMatch(/^a:[0-9a-f]{32}$/);
    counts.set(bucket ?? "", MAX_PER_ADDRESS_PER_HOUR);
    expect((await post(CONTEXT)).status).toBe(429);
  });

  it("stops calling Open-Meteo at the daily limit", async () => {
    const { post, calls, counts } = setup();
    counts.set("u:2026-04-14", MAX_UPSTREAM_PER_DAY);
    expect((await post(CONTEXT)).status).toBe(429);
    expect(calls).toEqual([]);
  });

  it("answers 502 without details when Open-Meteo fails", async () => {
    const { post } = setup({
      fetch: () => Promise.resolve(new Response("boom", { status: 503 })),
    });
    const response = await post(CONTEXT);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "weather_unavailable" });
  });

  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["2001:db8:0:1:aaaa::1", "2001:db8:0:1"],
    ["2001:0db8:0000:0001:bbbb:cccc:dddd:eeee", "2001:db8:0:1"],
    ["2001:db8::1", "2001:db8:0:0"],
  ])("groups %s as %s", (address, network) => {
    expect(networkOf(address)).toBe(network);
  });
});
