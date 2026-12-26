import { roundLocation } from "core";
import { createMockProvider } from "providers";
import { memoryStore } from "../backend/mock";
import { createMockCheckInStore, DEMO_CHECKINS_KEY } from "./store";

const input = {
  checked_at: "2026-05-01T08:00:00.000Z",
  timezone: "Europe/Vienna",
  exposures: [],
  location: {
    ...roundLocation({ lat: 48.21, lon: 16.37 }),
    source: "home" as const,
  },
};

describe("check-in store (AAI-044, demo)", () => {
  it("saves a check-in with context from the provider and lists newest first", async () => {
    const store = createMockCheckInStore(memoryStore(), createMockProvider());
    const a = await store.create(input);
    expect(a.ok).toBe(true);
    await store.contextSettled?.();
    await store.create({
      ...input,
      checked_at: "2026-05-02T08:00:00.000Z",
      location: null,
    });
    const list = await store.list();
    expect(list.ok && list.value.map((c) => c.checked_at)).toEqual([
      "2026-05-02T08:00:00.000Z",
      "2026-05-01T08:00:00.000Z",
    ]);
    expect(list.ok && list.value[0]?.context).toBeNull();
    expect(list.ok && list.value[1]?.context?.status).toBe("ok");
  });

  it("adds the weather later to a check-in made offline", async () => {
    const kv = memoryStore();
    const offline = createMockCheckInStore(
      kv,
      createMockProvider({ mode: "server_error" }),
    );
    await offline.create(input);
    await offline.contextSettled?.();
    const online = createMockCheckInStore(kv, createMockProvider());
    const before = await online.list();
    expect(before.ok && before.value[0]?.context?.status).toBe("unavailable");
    await online.retryContext?.();
    const after = await online.list();
    expect(after.ok && after.value[0]?.context?.status).toBe("ok");
  });

  it("keeps what was around when the weather arrives after the answer", async () => {
    const store = createMockCheckInStore(memoryStore(), createMockProvider());
    const a = await store.create(input);
    if (!a.ok) throw new Error("create failed");
    const exposures = [{ category: "animal" as const, item: "animals" }];
    await store.setAround(a.value.id, { exposures, exposures_noted: true });
    await store.contextSettled?.();
    const list = await store.list();
    expect(list.ok && list.value[0]).toMatchObject({
      exposures,
      exposures_noted: true,
      context: { status: "ok" },
    });
  });

  it("deletes a check-in, and deleting it again still succeeds", async () => {
    const store = createMockCheckInStore(memoryStore());
    const a = await store.create({ ...input, location: null });
    if (!a.ok) throw new Error("create failed");
    expect(await store.remove(a.value.id)).toEqual({ ok: true, value: null });
    expect(await store.remove(a.value.id)).toEqual({ ok: true, value: null });
    expect(await store.list()).toEqual({ ok: true, value: [] });
  });

  it("rejects unrounded locations and reports corrupt storage", async () => {
    const kv = memoryStore();
    const store = createMockCheckInStore(kv);
    const bad = await store.create({
      ...input,
      // @ts-expect-error raw values: the runtime check must still refuse them
      location: { lat: 48.2083, lon: 16.3731, source: "home" },
    });
    expect(bad).toEqual({ ok: false, error: "invalid_input" });
    kv.setItem(DEMO_CHECKINS_KEY, "{not json");
    expect(await store.list()).toEqual({ ok: false, error: "storage_corrupt" });
  });
});
