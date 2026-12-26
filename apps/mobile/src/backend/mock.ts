import { err, ok, type Result } from "core";
import type { WeatherProvider } from "providers";
import { z } from "zod";
import { ContextLookup, isWaiting, sameSpot, type Spot } from "./contextLookup";
import {
  StoredEpisode,
  type Backend,
  type BackendError,
  type EpisodeInput,
} from "./types";

/** Minimal key-value store; window.localStorage on web, a Map elsewhere and in tests. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEMO_STORAGE_KEY = "allergyai.demo.v1.episodes";

export function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

export function browserStore(): KeyValueStore {
  try {
    const ls = (globalThis as { localStorage?: KeyValueStore }).localStorage;
    if (ls) return ls;
  } catch {
    // Storage blocked (e.g. privacy mode): fall back to memory.
  }
  return memoryStore();
}

const StoredList = z.array(StoredEpisode);

let counter = 0;
function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  counter += 1;
  return `demo-${String(Date.now())}-${String(counter)}`;
}

/**
 * On-device backend: the demo preview and offline E2E (DECISIONS D13/D14) and the
 * on-phone release (D28). Data stays on this device; every read is validated with zod.
 */
const spotOf = (e: EpisodeInput): Spot => ({
  at: e.started_at,
  location: e.location,
});

export function createMockBackend(
  store: KeyValueStore = browserStore(),
  now: () => Date = () => new Date(),
  /** Looks up the weather of entries with a place, after they are stored. */
  provider: WeatherProvider | null = null,
  mode: "mock" | "local" = "mock",
): Backend {
  let last: { raw: string; episodes: StoredEpisode[] } | null = null;
  const read = (): Result<StoredEpisode[], BackendError> => {
    let raw: string | null;
    try {
      raw = store.getItem(DEMO_STORAGE_KEY);
    } catch {
      return err("storage_unavailable");
    }
    if (raw === null) return ok([]);
    // Every tap reads the list; checking months of entries again each time is slow.
    if (last?.raw === raw) return ok(last.episodes);
    try {
      const parsed = StoredList.safeParse(JSON.parse(raw));
      if (!parsed.success) return err("storage_corrupt");
      last = { raw, episodes: parsed.data };
      return ok(parsed.data);
    } catch {
      return err("storage_corrupt");
    }
  };

  const write = (
    episodes: StoredEpisode[],
  ): Result<StoredEpisode[], BackendError> => {
    try {
      store.setItem(DEMO_STORAGE_KEY, JSON.stringify(episodes));
      return ok(episodes);
    } catch {
      return err("storage_unavailable");
    }
  };

  const build = (
    input: EpisodeInput,
    id: string,
    createdAt: string,
  ): Result<StoredEpisode, BackendError> => {
    const parsed = StoredEpisode.safeParse({
      ...input,
      id,
      red_flag: input.red_flag_rules.length > 0,
      created_at: createdAt,
      updated_at: now().toISOString(),
    });
    return parsed.success ? ok(parsed.data) : err("invalid_input");
  };

  const lookup =
    provider &&
    new ContextLookup(provider, (id, spot, context) => {
      const r = read();
      const found = r.ok ? r.value.find((e) => e.id === id) : undefined;
      // Deleted, moved or answered in the meantime.
      if (!r.ok || !found || !sameSpot(spotOf(found), spot)) return false;
      if (found.context?.status === "ok") return false;
      return write(r.value.map((e) => (e.id === id ? { ...e, context } : e)))
        .ok;
    });
  /** Looks up what is missing, after the entry is stored. */
  const complete = (episode: StoredEpisode) => {
    if (isWaiting(episode)) void lookup?.start(episode.id, spotOf(episode));
  };

  const newestFirst = (a: StoredEpisode, b: StoredEpisode): number =>
    b.started_at.localeCompare(a.started_at);

  return {
    mode,
    listEpisodes() {
      const r = read();
      return Promise.resolve(r.ok ? ok([...r.value].sort(newestFirst)) : r);
    },
    getEpisode(id) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const found = r.value.find((e) => e.id === id);
      return Promise.resolve(found ? ok(found) : err("not_found"));
    },
    createEpisode(input, options) {
      const given = options?.keepContext === true || !lookup;
      const episode = build(
        given ? input : { ...input, context: null },
        newId(),
        now().toISOString(),
      );
      if (!episode.ok) return Promise.resolve(episode);
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const w = write([...r.value, episode.value]);
      if (!w.ok) return Promise.resolve(w);
      complete(episode.value);
      return Promise.resolve(ok(episode.value));
    },
    updateEpisode(id, input) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const existing = r.value.find((e) => e.id === id);
      if (!existing) return Promise.resolve(err("not_found"));
      const context = !lookup
        ? input.context
        : sameSpot(spotOf(existing), spotOf(input))
          ? existing.context
          : null;
      const episode = build({ ...input, context }, id, existing.created_at);
      if (!episode.ok) return Promise.resolve(episode);
      const w = write(r.value.map((e) => (e.id === id ? episode.value : e)));
      if (!w.ok) return Promise.resolve(w);
      complete(episode.value);
      return Promise.resolve(ok(episode.value));
    },
    async retryContext() {
      const r = read();
      if (!lookup || !r.ok) return;
      await lookup.catchUp(
        r.value.filter(isWaiting).map((e) => ({ id: e.id, spot: spotOf(e) })),
      );
    },
    contextSettled: () => lookup?.settled() ?? Promise.resolve(),
    onContextChange: (listener) => lookup?.onChange(listener) ?? (() => {}),
    deleteEpisode(id) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      if (!r.value.some((e) => e.id === id))
        return Promise.resolve(err("not_found"));
      const w = write(r.value.filter((e) => e.id !== id));
      return Promise.resolve(w.ok ? ok(null) : w);
    },
  };
}
