import { err } from "core";
import { createMockBackend, memoryStore } from "./mock";
import { createOutboxBackend, nextDelay, OUTBOX_STORAGE_KEY } from "./outbox";
import type { Backend, CreateOptions, EpisodeInput } from "./types";

const input: EpisodeInput = {
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  severity: 2,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
};

/** A server double: the mock backend plus a network switch and idempotency by key. */
function fakeServer() {
  const real = createMockBackend(memoryStore());
  const byKey = new Map<string, string>();
  const state = { online: true, calls: 0 };
  const server: Backend = {
    ...real,
    async createEpisode(i: EpisodeInput, o?: CreateOptions) {
      state.calls += 1;
      if (!state.online) return err("offline");
      const known = o?.idempotencyKey && byKey.get(o.idempotencyKey);
      if (known) return real.getEpisode(known);
      const r = await real.createEpisode(i);
      if (r.ok && o?.idempotencyKey) byKey.set(o.idempotencyKey, r.value.id);
      return r;
    },
    listEpisodes: () =>
      state.online ? real.listEpisodes() : Promise.resolve(err("offline")),
  };
  return { server, state, real };
}

let n = 0;
const keys = () => `k${String((n += 1))}`;

describe("offline outbox (AAI-020)", () => {
  it("online: saves straight through and leaves nothing queued", async () => {
    const { server } = fakeServer();
    const outbox = createOutboxBackend(server, memoryStore(), { newKey: keys });
    const r = await outbox.createEpisode(input);
    expect(r.ok && r.value.pending_sync).toBeFalsy();
    expect(outbox.pendingCount()).toBe(0);
  });

  it("network failure: episode stays queued, flagged unsynced, and syncs on reconnect", async () => {
    const { server, state, real } = fakeServer();
    const store = memoryStore();
    const outbox = createOutboxBackend(server, store, { newKey: keys });
    state.online = false;

    const r = await outbox.createEpisode(input);
    expect(r.ok && r.value.pending_sync).toBe(true);
    expect(outbox.pendingCount()).toBe(1);
    expect(store.getItem(OUTBOX_STORAGE_KEY)).toContain("sneezing");
    const listed = await outbox.listEpisodes();
    expect(listed.ok && listed.value.map((e) => e.pending_sync)).toEqual([
      true,
    ]);
    expect(await outbox.flush()).toEqual({ synced: 0, remaining: 1 });

    state.online = true;
    expect(await outbox.flush()).toEqual({ synced: 1, remaining: 0 });
    const after = await outbox.listEpisodes();
    expect(after.ok && after.value.map((e) => e.pending_sync)).toEqual([
      undefined,
    ]);
    const onServer = await real.listEpisodes();
    expect(onServer.ok && onServer.value).toHaveLength(1);
  });

  it("a retry after a lost reply does not duplicate (same idempotency key)", async () => {
    const { server, real } = fakeServer();
    const store = memoryStore();
    // The server saved it, but the reply was lost: the outbox still holds the item.
    const lost: Backend = {
      ...server,
      async createEpisode(i, o) {
        await server.createEpisode(i, o);
        return err("offline");
      },
    };
    await createOutboxBackend(lost, store, {
      newKey: () => "same",
    }).createEpisode(input);
    const outbox = createOutboxBackend(server, store);
    expect(await outbox.flush()).toEqual({ synced: 1, remaining: 0 });
    const onServer = await real.listEpisodes();
    expect(onServer.ok && onServer.value).toHaveLength(1);
  });

  it("queued episodes can be edited and deleted before they sync", async () => {
    const { server, state } = fakeServer();
    const outbox = createOutboxBackend(server, memoryStore(), { newKey: keys });
    state.online = false;
    const r = await outbox.createEpisode(input);
    if (!r.ok) throw new Error("setup");
    const edited = await outbox.updateEpisode(r.value.id, {
      ...input,
      severity: 3,
    });
    expect(edited.ok && edited.value.severity).toBe(3);
    expect((await outbox.getEpisode(r.value.id)).ok).toBe(true);
    expect((await outbox.deleteEpisode(r.value.id)).ok).toBe(true);
    expect(outbox.pendingCount()).toBe(0);
  });

  it("invalid input is reported, not queued", async () => {
    const { server } = fakeServer();
    const outbox = createOutboxBackend(server, memoryStore(), { newKey: keys });
    const r = await outbox.createEpisode({ ...input, symptoms: [] });
    expect(r).toEqual({ ok: false, error: "invalid_input" });
    expect(outbox.pendingCount()).toBe(0);
  });

  it("queued episodes belong to the user who logged them", async () => {
    const { server, state, real } = fakeServer();
    const store = memoryStore();
    let user: string | null = "alice";
    const outbox = createOutboxBackend(server, store, {
      newKey: keys,
      owner: () => user,
    });
    state.online = false;
    await outbox.createEpisode(input);
    expect(outbox.pendingCount()).toBe(1);

    user = "bob";
    state.online = true;
    expect(await outbox.flush()).toEqual({ synced: 0, remaining: 0 });
    const bobSees = await outbox.listEpisodes();
    expect(bobSees.ok && bobSees.value).toEqual([]);
    const onServer = await real.listEpisodes();
    expect(onServer.ok && onServer.value).toHaveLength(0);

    user = "alice";
    expect(await outbox.flush()).toEqual({ synced: 1, remaining: 0 });
  });

  it("backs off 5 s, 15 s, 1 min, then 5 min", () => {
    expect([0, 1, 2, 3, 9].map(nextDelay)).toEqual([
      5_000, 15_000, 60_000, 300_000, 300_000,
    ]);
  });
});
