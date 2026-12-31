import { createMockCheckInStore, setCheckInStore } from "../../checkins/store";
import { demoEpisodes, ExportBundle, roundLocation } from "core";
import type { EpisodeInput } from "../../backend";
import { createMockBackend, memoryStore } from "../../backend/mock";
import { createI18n } from "../../i18n";
import { buildDemoReport } from "../report/demoReport";
import { saveReport, setReportStore } from "../report/store";
import { buildExport, exportFileName, exportText } from "./buildExport";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const now = new Date("2026-05-20T12:00:00Z");
const profile = {
  locale: "en" as const,
  units: "metric" as const,
  timezone: "Europe/Vienna",
  home: { ...roundLocation({ lat: 48.21, lon: 16.37 }), placeName: "Vienna" },
  knownAllergies: ["pollen.birch" as const],
};

async function seeded(count: number) {
  const backend = createMockBackend(memoryStore());
  for (const e of demoEpisodes(now, count)) {
    const input: EpisodeInput = { ...e, red_flag_rules: [] };
    await backend.createEpisode(input, { keepContext: true });
  }
  return backend;
}

beforeEach(() => {
  setReportStore(memoryStore());
  setCheckInStore(createMockCheckInStore(memoryStore()));
});

describe("export on the demo build (AAI-032)", () => {
  it("contains every stored episode, the profile and the latest report", async () => {
    const backend = await seeded(5);
    const listed = await backend.listEpisodes();
    if (!listed.ok) throw new Error("list failed");
    const report = buildDemoReport(listed.value, "en", now, createI18n("en").t);
    const store = memoryStore();
    setReportStore(store);
    saveReport(store, {
      report,
      basis: "x",
      created_at: now.toISOString(),
    });

    const r = await buildExport(backend, profile, now);
    if (!r.ok) throw new Error(r.error);
    const bundle = r.value;
    expect(ExportBundle.safeParse(bundle).success).toBe(true);
    expect(bundle.source).toBe("demo");
    expect(bundle.episodes.map((e) => e.id).sort()).toEqual(
      listed.value.map((e) => e.id).sort(),
    );
    expect(bundle.profile?.home?.place_name).toBe("Vienna");
    expect(bundle.profile?.known_allergies).toEqual(["pollen.birch"]);
    expect(bundle.reports).toHaveLength(1);
    expect(bundle.attribution.length).toBeGreaterThan(0);
  });

  it("works with no data at all", async () => {
    const r = await buildExport(await seeded(0), null, now);
    expect(r.ok && r.value.episodes).toEqual([]);
  });

  it("writes JSON that round-trips and CSV with a header row", async () => {
    const r = await buildExport(await seeded(2), profile, now);
    if (!r.ok) throw new Error(r.error);
    const json = JSON.parse(exportText(r.value, "json")) as unknown;
    expect(ExportBundle.parse(json)).toEqual(r.value);
    expect(exportText(r.value, "csv").split("\r\n")[0]).toMatch(
      /^id,started_at,/,
    );
    expect(exportFileName("csv", now)).toBe(
      "allergyai-episodes-2026-05-20.csv",
    );
    // The person's own date, not the one in UTC.
    expect(exportFileName("json", new Date(2026, 4, 20, 0, 30))).toBe(
      "allergyai-export-2026-05-20.json",
    );
  });

  it("reports a storage failure instead of an empty file", async () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    const r = await buildExport(createMockBackend(broken), profile, now);
    expect(r).toEqual({ ok: false, error: "storage_unavailable" });
  });
});
