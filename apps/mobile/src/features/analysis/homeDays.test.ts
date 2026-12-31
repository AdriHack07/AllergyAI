import { err, ok, roundLocation, type DayRecord } from "core";
import type { DaysRequest, WeatherProvider } from "providers";
import { memoryStore } from "../../backend/mock";
import { APP_STORAGE_PREFIX } from "../deletion/demoWipe";
import { cachedHomeDays, HOME_DAYS_KEY, loadHomeDays } from "./homeDays";

const home = roundLocation({ lat: 48.21, lon: 16.37 });
const record = (date: string): DayRecord => ({
  date,
  values: {
    temperature_mean_c: 10,
    temperature_max_c: 15,
    humidity_mean_pct: 60,
    wind_max_kmh: 10,
    precipitation_sum_mm: 0,
    european_aqi_max: 30,
    pollen_mean_grains_m3: null,
  },
});
const datesOf = ({ from, to }: DaysRequest) => {
  const out: string[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000)
    out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};

function setup() {
  const asked: DaysRequest[] = [];
  let online = true;
  const provider: WeatherProvider = {
    name: "test",
    attribution: "credit",
    getContext: () => Promise.resolve(err({ kind: "timeout" })),
    getDays: (r) => {
      asked.push(r);
      return Promise.resolve(
        online ? ok(datesOf(r).map(record)) : err({ kind: "timeout" }),
      );
    },
  };
  const store = memoryStore();
  const load = (now: string, over: object = {}) =>
    loadHomeDays({
      home,
      timezone: "Europe/Vienna",
      now: new Date(now),
      provider,
      store,
      ...over,
    });
  return {
    asked,
    store,
    load,
    goOffline: () => {
      online = false;
    },
  };
}

describe("loadHomeDays (AAI-151)", () => {
  it("asks for 90 days up to yesterday, then only for new ones", async () => {
    const { asked, load, store } = setup();
    const first = await load("2026-05-20T12:00:00Z");
    expect(first?.days).toHaveLength(90);
    expect(first?.attribution).toBe("credit");
    expect(asked[0]).toMatchObject({ from: "2026-02-19", to: "2026-05-19" });
    await load("2026-05-20T18:00:00Z");
    expect(asked).toHaveLength(1);
    const later = await load("2026-05-22T12:00:00Z");
    expect(asked[1]).toMatchObject({ from: "2026-05-20", to: "2026-05-21" });
    expect(later?.days).toHaveLength(90);
    // Under the app's own prefix, so "delete everything" removes it.
    expect(HOME_DAYS_KEY.startsWith(APP_STORAGE_PREFIX)).toBe(true);
    expect(store.getItem(HOME_DAYS_KEY)).not.toBeNull();
  });

  it("gives what is on the phone without asking", async () => {
    const { asked, load, store } = setup();
    const cached = () =>
      cachedHomeDays({
        home,
        timezone: "Europe/Vienna",
        now: new Date("2026-05-22T12:00:00Z"),
        provider: { name: "test", getContext: jest.fn() },
        store,
      });
    expect(cached()).toBeNull();
    await load("2026-05-20T12:00:00Z");
    expect(cached()?.days).toHaveLength(88);
    expect(asked).toHaveLength(1);
  });

  it("uses what it has without a connection, and nothing after a move", async () => {
    const { load, goOffline } = setup();
    await load("2026-05-20T12:00:00Z");
    goOffline();
    expect((await load("2026-05-21T12:00:00Z"))?.days).toHaveLength(89);
    const graz = roundLocation({ lat: 47.07, lon: 15.44 });
    expect(await load("2026-05-21T12:00:00Z", { home: graz })).toBeNull();
  });

  it("does without a source, and with unreadable storage", async () => {
    const { load, store } = setup();
    expect(await load("2026-05-20T12:00:00Z", { provider: null })).toBeNull();
    store.setItem(HOME_DAYS_KEY, "{not json");
    expect((await load("2026-05-20T12:00:00Z"))?.days).toHaveLength(90);
  });
});
