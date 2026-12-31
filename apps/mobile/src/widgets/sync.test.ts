import { roundLocation } from "core";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockCheckInStore } from "../checkins/store";
import { syncWidget, type SyncDeps } from "./sync";
import type {
  WidgetBridge,
  WidgetContent,
  WidgetLabels,
  WidgetLog,
} from "./types";

function setup(pending: unknown[], change: Partial<SyncDeps> = {}) {
  const store = memoryStore();
  let shown: WidgetContent | null = null;
  let waiting = pending;
  const bridge: WidgetBridge = {
    readPending: () => Promise.resolve(waiting),
    write: (content) => {
      shown = content;
      waiting = content.pending;
      return Promise.resolve();
    },
  };
  const deps: SyncDeps = {
    bridge,
    backend: createMockBackend(store),
    checkIns: createMockCheckInStore(store),
    store,
    allowed: true,
    labels: { title: "How are you feeling?" } as WidgetLabels,
    profile: {
      home: {
        ...roundLocation({ lat: 48.2083, lon: 16.3731 }),
        placeName: "Vienna",
      },
      locale: "en",
    },
    ...change,
  };
  return { deps, shown: () => shown };
}

const log = (change: Partial<WidgetLog> = {}): WidgetLog => ({
  id: "widget-1",
  level: 2,
  symptom: "sneezing",
  at: "2026-12-22T07:42:00.000Z",
  timezone: "Europe/Vienna",
  ...change,
});

const episodes = async (deps: SyncDeps) => {
  const r = await deps.backend.listEpisodes();
  return r.ok ? r.value : [];
};

describe("syncWidget", () => {
  it("stores an episode with the time it was tapped and home as its place", async () => {
    const { deps, shown } = setup([log()]);
    expect(await syncWidget(deps)).toBe(1);
    expect(await episodes(deps)).toEqual([
      expect.objectContaining({
        severity: 2,
        symptoms: ["sneezing"],
        started_at: "2026-12-22T07:42:00.000Z",
        timezone: "Europe/Vienna",
        location: { lat: 48.21, lon: 16.37, source: "home" },
        red_flag: false,
      }),
    ]);
    expect(shown()).toMatchObject({ ready: true, pending: [] });
  });

  it("stores Fine as a check-in", async () => {
    const { deps } = setup([log({ level: 0, symptom: "" })]);
    await syncWidget(deps);
    const r = await deps.checkIns.list();
    expect(r.ok && r.value).toHaveLength(1);
    expect(await episodes(deps)).toHaveLength(0);
  });

  it("stores a log once, also when the widget could not be cleared", async () => {
    const { deps } = setup([log()]);
    const stuck: SyncDeps = {
      ...deps,
      bridge: { ...deps.bridge, write: () => Promise.reject(new Error()) },
    };
    await expect(syncWidget(stuck)).rejects.toThrow();
    expect(await syncWidget(deps)).toBe(0);
    expect(await episodes(deps)).toHaveLength(1);
  });

  it("keeps a log that could not be stored for the next time", async () => {
    const { deps, shown } = setup([log()]);
    const createEpisode = () =>
      Promise.resolve({ ok: false, error: "storage_unavailable" } as const);
    await syncWidget({ ...deps, backend: { ...deps.backend, createEpisode } });
    expect(shown()?.pending).toHaveLength(1);
    expect(await syncWidget(deps)).toBe(1);
  });

  it("stores nothing without consent and clears the widget", async () => {
    const { deps, shown } = setup([log()], { allowed: false });
    expect(await syncWidget(deps)).toBe(0);
    expect(await episodes(deps)).toHaveLength(0);
    expect(shown()).toMatchObject({ ready: false, symptoms: [], pending: [] });
  });

  it("skips damaged logs", async () => {
    const { deps } = setup([{ id: "x" }, log({ symptom: "nonsense" })]);
    await syncWidget(deps);
    expect(await episodes(deps)).toHaveLength(0);
  });

  it("offers the usual symptoms, never a red-flag one, and shares no entries", async () => {
    const { deps, shown } = setup([
      log({ id: "a", symptom: "cough" }),
      log({ id: "b", symptom: "throat_swelling" }),
    ]);
    await syncWidget(deps);
    expect(shown()?.symptoms.map((s) => s.code)).toEqual([
      "cough",
      "sneezing",
      "runny_nose",
      "blocked_nose",
    ]);
    const shared = JSON.stringify(shown());
    expect(shared).not.toContain("Vienna");
    expect(shared).not.toContain("swelling");
    expect(shared).not.toMatch(/pollen|started_at/);
  });
});
