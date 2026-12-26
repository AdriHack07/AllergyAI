import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { roundLocation } from "core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cacheKey, createMemoryCache } from "./cache.js";
import {
  AIR_VARS,
  createOpenMeteoProvider,
  OPEN_METEO_ATTRIBUTION,
  summariseDay,
} from "./open-meteo.js";

const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(
          `../../../fixtures/providers/open-meteo/${name}.json`,
          import.meta.url,
        ),
      ),
      "utf8",
    ),
  );

// Network disabled: any real fetch fails the test.
const realFetch = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = () => {
    throw new Error("network disabled in tests");
  };
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

interface Reply {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  throws?: "abort" | "network";
}

/** Fake fetch: routes by host, records every URL. */
function fakeFetch(routes: Record<string, Reply[] | Reply>) {
  const calls: string[] = [];
  const fn = (url: string, init: { signal: AbortSignal }) => {
    calls.push(url);
    const host = new URL(url).host;
    const route = routes[host];
    const reply = Array.isArray(route) ? (route.shift() ?? route[0]) : route;
    if (!reply) return Promise.reject(new Error(`no route for ${host}`));
    if (reply.throws === "abort")
      return new Promise<never>((_, reject) => {
        init.signal.addEventListener("abort", () => {
          reject(new Error("aborted"));
        });
      });
    if (reply.throws === "network") return Promise.reject(new Error("offline"));
    return Promise.resolve({
      status: reply.status ?? 200,
      headers: { get: (n: string) => reply.headers?.[n.toLowerCase()] ?? null },
      json: () =>
        reply.body === "not json"
          ? Promise.reject(new Error("bad json"))
          : Promise.resolve(reply.body),
    });
  };
  return { fn, calls };
}

const AT = "2026-04-14T08:30:00Z";
const NOW_RECENT = Date.parse("2026-04-15T10:00:00Z"); // 1 day later → forecast
const NOW_OLD = Date.parse("2026-05-14T10:00:00Z"); // 30 days later → archive
const vienna = {
  ...roundLocation({ lat: 48.21, lon: 16.37 }),
  at: AT,
  variables: ["weather", "pollen", "air_quality"] as const,
};

const okRoutes = () => ({
  "api.open-meteo.com": { body: fixture("forecast-vienna-2026-04-14") },
  "archive-api.open-meteo.com": { body: fixture("archive-vienna-2026-04-14") },
  "air-quality-api.open-meteo.com": {
    body: fixture("air-quality-vienna-2026-04-14"),
  },
});
const noSleep = () => Promise.resolve();

describe("Open-Meteo adapter", () => {
  it("maps the forecast and air-quality hour to a snapshot with attribution", async () => {
    const f = fakeFetch(okRoutes());
    const p = createOpenMeteoProvider({ fetch: f.fn, now: () => NOW_RECENT });
    const r = await p.getContext(vienna);
    expect(r.ok).toBe(true);
    if (!r.ok || r.value.status !== "ok") return;
    expect(r.value.source).toBe("open-meteo-forecast");
    expect(r.value.temperature_c).toBeCloseTo(9.1, 1);
    expect(r.value.pollen_status).toBe("ok");
    expect(r.value.pollen_grains_m3?.birch).toBeGreaterThan(200);
    expect(r.value.european_aqi).toBeTypeOf("number");
    expect(r.value.attribution).toBe(OPEN_METEO_ATTRIBUTION);
    expect(r.value.provider_version).toBe("open-meteo-1");
    expect(f.calls.map((u) => new URL(u).host).sort()).toEqual([
      "air-quality-api.open-meteo.com",
      "api.open-meteo.com",
    ]);
  });

  it("uses the Archive API for episodes older than 2 days", async () => {
    const f = fakeFetch(okRoutes());
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_OLD,
    }).getContext(vienna);
    expect(r.ok && r.value.status === "ok" && r.value.source).toBe(
      "open-meteo-archive",
    );
    expect(f.calls.some((u) => u.includes("archive-api.open-meteo.com"))).toBe(
      true,
    );
  });

  it("sums up the whole day next to the hour (AAI-151)", async () => {
    const f = fakeFetch(okRoutes());
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
    }).getContext(vienna);
    if (!r.ok || r.value.status !== "ok") throw new Error("no context");
    const { day } = r.value;
    expect(day?.temperature_max_c).toBeGreaterThan(
      day?.temperature_mean_c ?? Infinity,
    );
    expect(day?.pollen_mean_grains_m3?.birch).toBeGreaterThan(0);
    expect(day?.pm2_5_mean_ugm3).toBeGreaterThan(0);
    // The recorded answer is from before ozone was asked for.
    expect(day?.ozone_max_ugm3).toBeNull();
    expect(AIR_VARS.split(",")).toContain("ozone");
  });

  it("keeps the highest hour of ozone (AAI-171)", () => {
    const time = Array.from(
      { length: 24 },
      (_, h) => `2026-07-01T${String(h).padStart(2, "0")}:00`,
    );
    const flat = time.map(() => 1);
    const day = summariseDay("2026-07-01", null, {
      time,
      pm10: flat,
      pm2_5: flat,
      european_aqi: flat,
      ozone: time.map((_, h) => (h === 15 ? 131 : 60)),
      alder_pollen: flat,
      birch_pollen: flat,
      grass_pollen: flat,
      mugwort_pollen: flat,
      olive_pollen: flat,
      ragweed_pollen: flat,
    });
    expect(day).toMatchObject({ ozone_max_ugm3: 131, pm2_5_mean_ugm3: 1 });
  });

  it("fetches a run of days with one request to each API", async () => {
    const f = fakeFetch(okRoutes());
    const p = createOpenMeteoProvider({ fetch: f.fn, now: () => NOW_OLD });
    const request = {
      lat: vienna.lat,
      lon: vienna.lon,
      from: "2026-04-14",
      to: "2026-04-14",
      timezone: "Europe/Vienna",
    };
    const r = await p.getDays?.(request);
    expect(r?.ok && r.value.map((d) => d.date)).toEqual(["2026-04-14"]);
    expect(f.calls).toHaveLength(2);
    for (const url of f.calls) {
      const q = new URL(url).searchParams;
      expect(q.get("timezone")).toBe("Europe/Vienna");
      expect(q.get("start_date")).toBe("2026-04-14");
    }
    // Refused before anything is sent.
    // @ts-expect-error a raw value: the runtime guard must still refuse it
    const raw = await p.getDays?.({ ...request, lat: 48.208176 });
    expect(raw?.ok).toBe(false);
    const backwards = await p.getDays?.({ ...request, from: "2026-04-15" });
    expect(backwards?.ok).toBe(false);
    expect(f.calls).toHaveLength(2);
  });

  it("asks again later rather than keeping half a day", async () => {
    const f = fakeFetch({
      ...okRoutes(),
      "air-quality-api.open-meteo.com": { status: 500 },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      sleep: noSleep,
    }).getDays?.({
      ...vienna,
      from: "2026-04-14",
      to: "2026-04-14",
      timezone: "GMT",
    });
    expect(r?.ok).toBe(false);
    const short = {
      time: ["2026-04-14T00:00"],
      temperature_2m: [5],
      relative_humidity_2m: [5],
      wind_speed_10m: [5],
      precipitation: [0],
      surface_pressure: [1000],
    };
    expect(summariseDay("2026-04-14", short, null)).toMatchObject({
      temperature_mean_c: null,
      pollen_mean_grains_m3: null,
    });
  });

  it("never sends coordinates with more than 2 decimals", async () => {
    const f = fakeFetch(okRoutes());
    const p = createOpenMeteoProvider({ fetch: f.fn, now: () => NOW_RECENT });
    await p.getContext({
      ...vienna,
      ...roundLocation({ lat: 48.2, lon: 16.37 }),
    });
    for (const url of f.calls) {
      const u = new URL(url);
      for (const k of ["latitude", "longitude"]) {
        expect(u.searchParams.get(k)).toMatch(/^-?\d+(\.\d{1,2})?$/);
      }
    }
    // @ts-expect-error a raw value: the runtime guard must still refuse it
    const raw = await p.getContext({ ...vienna, lat: 48.208176 });
    expect(raw).toEqual({
      ok: false,
      error: { kind: "invalid_request", reason: "unrounded_coordinates" },
    });
    expect(f.calls).toHaveLength(2);
  });

  it("reports pollen as out of coverage outside Europe", async () => {
    const f = fakeFetch({
      ...okRoutes(),
      "air-quality-api.open-meteo.com": {
        body: fixture("air-quality-new-york-2026-04-14"),
      },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
    }).getContext({
      ...vienna,
      ...roundLocation({ lat: 40.71, lon: -74.01 }),
    });
    expect(r.ok && r.value.status === "ok" && r.value.pollen_status).toBe(
      "out_of_coverage",
    );
    expect(
      r.ok && r.value.status === "ok" && r.value.pollen_grains_m3,
    ).toBeNull();
  });

  it("switches to the commercial endpoints with OPEN_METEO_API_KEY", async () => {
    const f = fakeFetch({
      "customer-api.open-meteo.com": {
        body: fixture("forecast-vienna-2026-04-14"),
      },
      "customer-air-quality-api.open-meteo.com": {
        body: fixture("air-quality-vienna-2026-04-14"),
      },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      apiKey: "test-key",
      now: () => NOW_RECENT,
    }).getContext(vienna);
    expect(r.ok).toBe(true);
    expect(
      f.calls.every(
        (u) => new URL(u).searchParams.get("apikey") === "test-key",
      ),
    ).toBe(true);
  });

  it("retries 429 honouring Retry-After, then succeeds", async () => {
    const sleeps: number[] = [];
    const f = fakeFetch({
      ...okRoutes(),
      "api.open-meteo.com": [
        { status: 429, headers: { "retry-after": "2" } },
        { body: fixture("forecast-vienna-2026-04-14") },
      ],
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    }).getContext(vienna);
    expect(r.ok).toBe(true);
    expect(sleeps).toEqual([2000]);
  });

  it("gives up after 3 tries on 5xx with exponential backoff", async () => {
    const sleeps: number[] = [];
    const f = fakeFetch({
      ...okRoutes(),
      "api.open-meteo.com": { status: 503 },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    }).getContext(vienna);
    expect(r).toEqual({
      ok: false,
      error: { kind: "server_error", status: 503 },
    });
    expect(
      f.calls.filter((u) => u.includes("//api.open-meteo.com")),
    ).toHaveLength(3);
    expect(sleeps).toEqual([500, 1000]);
  });

  it("returns rate_limited after repeated 429s", async () => {
    const f = fakeFetch({
      ...okRoutes(),
      "api.open-meteo.com": { status: 429 },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
      sleep: noSleep,
    }).getContext(vienna);
    expect(r).toEqual({
      ok: false,
      error: { kind: "rate_limited", retryAfterSeconds: null },
    });
  });

  it("times out", async () => {
    vi.useFakeTimers();
    const f = fakeFetch({
      ...okRoutes(),
      "api.open-meteo.com": { throws: "abort" },
    });
    const promise = createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
      timeoutMs: 100,
      maxTries: 1,
    }).getContext(vienna);
    await vi.advanceTimersByTimeAsync(150);
    expect(await promise).toEqual({ ok: false, error: { kind: "timeout" } });
    vi.useRealTimers();
  });

  it("rejects a malformed body", async () => {
    const f = fakeFetch({
      ...okRoutes(),
      "api.open-meteo.com": { body: { hourly: { time: "x" } } },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
    }).getContext(vienna);
    expect(r).toEqual({ ok: false, error: { kind: "malformed_response" } });
  });

  it("keeps weather when air quality fails, marking pollen unavailable", async () => {
    const f = fakeFetch({
      ...okRoutes(),
      "air-quality-api.open-meteo.com": { status: 503 },
    });
    const r = await createOpenMeteoProvider({
      fetch: f.fn,
      now: () => NOW_RECENT,
      sleep: noSleep,
    }).getContext(vienna);
    expect(r.ok && r.value.status === "ok" && r.value.pollen_status).toBe(
      "unavailable",
    );
    expect(r.ok && r.value.status === "ok" && r.value.european_aqi).toBeNull();
  });

  it("caches by rounded coords + UTC hour + variables (1 h for forecast)", async () => {
    let t = NOW_RECENT;
    const cache = createMemoryCache(() => t);
    const f = fakeFetch(okRoutes());
    const p = createOpenMeteoProvider({ fetch: f.fn, cache, now: () => t });
    await p.getContext(vienna);
    await p.getContext({ ...vienna, at: "2026-04-14T08:59:00Z" });
    expect(f.calls).toHaveLength(2);
    t += 2 * 3600 * 1000;
    await p.getContext(vienna);
    expect(f.calls).toHaveLength(4);
    expect(cacheKey(vienna)).toBe(
      "48.21,16.37|2026-04-14T08|air_quality,pollen,weather",
    );
  });
});
