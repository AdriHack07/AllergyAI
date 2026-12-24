import { roundLocation } from "core";
import { createMockProvider } from "providers";
import { DEMO_STORAGE_KEY, createMockBackend, memoryStore } from "./mock";
import type { EpisodeInput } from "./types";

const input: EpisodeInput = {
  started_at: "2026-12-14T08:00:00.000Z",
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
};

describe("mock backend", () => {
  it("creates, lists newest first, updates and deletes", async () => {
    const b = createMockBackend(memoryStore());
    const first = await b.createEpisode(input);
    const second = await b.createEpisode({
      ...input,
      started_at: "2026-12-14T10:00:00.000Z",
    });
    if (!first.ok || !second.ok) throw new Error("create failed");
    const list = await b.listEpisodes();
    expect(list.ok && list.value.map((e) => e.id)).toEqual([
      second.value.id,
      first.value.id,
    ]);

    const updated = await b.updateEpisode(first.value.id, {
      ...input,
      severity: 3,
    });
    expect(updated.ok && updated.value.severity).toBe(3);

    expect((await b.deleteEpisode(first.value.id)).ok).toBe(true);
    expect(await b.getEpisode(first.value.id)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("persists across instances sharing a store", async () => {
    const store = memoryStore();
    await createMockBackend(store).createEpisode(input);
    const list = await createMockBackend(store).listEpisodes();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("marks red flags from the detector's rule ids", async () => {
    const b = createMockBackend(memoryStore());
    const r = await b.createEpisode({
      ...input,
      red_flag_rules: ["breathing"],
    });
    expect(r.ok && r.value.red_flag).toBe(true);
  });

  it("rejects invalid input and corrupt storage without throwing", async () => {
    const store = memoryStore();
    const b = createMockBackend(store);
    expect(await b.createEpisode({ ...input, severity: 4 })).toEqual({
      ok: false,
      error: "invalid_input",
    });
    store.setItem(DEMO_STORAGE_KEY, "{not json");
    expect(await b.listEpisodes()).toEqual({
      ok: false,
      error: "storage_corrupt",
    });
  });

  it("returns not_found for unknown ids", async () => {
    const b = createMockBackend(memoryStore());
    expect((await b.updateEpisode("nope", input)).ok).toBe(false);
    expect((await b.deleteEpisode("nope")).ok).toBe(false);
  });
});

describe("mock backend context (simulated server snapshot)", () => {
  it("attaches context from the provider when the episode has a location", async () => {
    const b = createMockBackend(memoryStore(), undefined, createMockProvider());
    const r = await b.createEpisode({
      ...input,
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "manual_place",
      },
    });
    expect(r.ok && r.value.context?.status).toBe("ok");
  });

  it("stores an honest unavailable state when the provider fails", async () => {
    const b = createMockBackend(
      memoryStore(),
      undefined,
      createMockProvider({ mode: "server_error" }),
    );
    const r = await b.createEpisode({
      ...input,
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "manual_place",
      },
    });
    expect(r.ok && r.value.context).toEqual({
      status: "unavailable",
      reason: "provider_unavailable",
    });
  });
});
