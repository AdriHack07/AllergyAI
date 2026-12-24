import { roundLocation } from "core";
import { createMockProvider } from "providers";
import { DEMO_STORAGE_KEY, createMockBackend, memoryStore } from "./mock";
import type { Backend, EpisodeInput } from "./types";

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

const vienna = {
  ...roundLocation({ lat: 48.21, lon: 16.37 }),
  source: "manual_place",
} as const;

describe("mock backend context (looked up after saving)", () => {
  const contextOf = async (b: Backend, id: string) => {
    await b.contextSettled?.();
    const r = await b.getEpisode(id);
    return r.ok ? r.value.context : undefined;
  };
  /** A provider that answers when told to. */
  const slow = () => {
    const online = createMockProvider();
    const waiting: (() => void)[] = [];
    let calls = 0;
    const provider: typeof online = {
      ...online,
      getContext: async (r) => {
        calls += 1;
        await new Promise<void>((resolve) => waiting.push(resolve));
        return online.getContext(r);
      },
    };
    return {
      provider,
      calls: () => calls,
      answer: () => {
        for (const go of waiting.splice(0)) go();
      },
    };
  };

  it("completes a stored episode that has a place", async () => {
    const b = createMockBackend(memoryStore(), undefined, createMockProvider());
    const r = await b.createEpisode({ ...input, location: vienna });
    if (!r.ok) throw new Error(r.error);
    expect((await contextOf(b, r.value.id))?.status).toBe("ok");
  });

  it("stores an honest unavailable state when the provider fails", async () => {
    const b = createMockBackend(
      memoryStore(),
      undefined,
      createMockProvider({ mode: "server_error" }),
    );
    const r = await b.createEpisode({ ...input, location: vienna });
    if (!r.ok) throw new Error(r.error);
    expect(await contextOf(b, r.value.id)).toEqual({
      status: "unavailable",
      reason: "provider_unavailable",
    });
  });

  it("stores the episode before the weather answers, and says when it is in", async () => {
    const store = memoryStore();
    const { provider, calls, answer } = slow();
    const b = createMockBackend(store, undefined, provider);
    const changed = jest.fn();
    b.onContextChange?.(changed);
    const r = await b.createEpisode({ ...input, location: vienna });
    if (!r.ok) throw new Error(r.error);
    // The app is closed here: a new start finds the entry.
    const restarted = await createMockBackend(store).listEpisodes();
    expect(restarted.ok && restarted.value).toHaveLength(1);

    // More taps meanwhile neither ask again nor get lost.
    await b.updateEpisode(r.value.id, {
      ...input,
      location: vienna,
      severity: 3,
    });
    expect(calls()).toBe(1);
    expect(changed).not.toHaveBeenCalled();
    answer();
    expect((await contextOf(b, r.value.id))?.status).toBe("ok");
    const after = await b.getEpisode(r.value.id);
    expect(after.ok && after.value.severity).toBe(3);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("drops an answer for an entry that was deleted or moved", async () => {
    const store = memoryStore();
    const { provider, answer } = slow();
    const b = createMockBackend(store, undefined, provider);
    const gone = await b.createEpisode({ ...input, location: vienna });
    const moved = await b.createEpisode({ ...input, location: vienna });
    if (!gone.ok || !moved.ok) throw new Error("create failed");
    await b.deleteEpisode(gone.value.id);
    await b.updateEpisode(moved.value.id, { ...input, location: null });
    answer();
    expect(await contextOf(b, moved.value.id)).toBeNull();
    const list = await b.listEpisodes();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("keeps the weather when something else is edited offline", async () => {
    const store = memoryStore();
    const online = createMockBackend(store, undefined, createMockProvider());
    const r = await online.createEpisode({ ...input, location: vienna });
    if (!r.ok) throw new Error(r.error);
    await online.contextSettled?.();
    const offline = createMockBackend(
      store,
      undefined,
      createMockProvider({ mode: "server_error" }),
    );
    await offline.updateEpisode(r.value.id, {
      ...input,
      location: vienna,
      notes: "x",
    });
    expect((await contextOf(offline, r.value.id))?.status).toBe("ok");
  });
});
