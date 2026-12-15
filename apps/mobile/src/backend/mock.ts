import { err, ok, type Result } from "core";
import { z } from "zod";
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
 * Mock backend for the demo preview and offline E2E (DECISIONS D13/D14).
 * Data stays in this browser; every read is validated with zod.
 */
export function createMockBackend(
  store: KeyValueStore = browserStore(),
  now: () => Date = () => new Date(),
): Backend {
  const read = (): Result<StoredEpisode[], BackendError> => {
    let raw: string | null;
    try {
      raw = store.getItem(DEMO_STORAGE_KEY);
    } catch {
      return err("storage_unavailable");
    }
    if (raw === null) return ok([]);
    try {
      const parsed = StoredList.safeParse(JSON.parse(raw));
      return parsed.success ? ok(parsed.data) : err("storage_corrupt");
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

  const newestFirst = (a: StoredEpisode, b: StoredEpisode): number =>
    b.started_at.localeCompare(a.started_at);

  return {
    mode: "mock",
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
    createEpisode(input) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const episode = build(input, newId(), now().toISOString());
      if (!episode.ok) return Promise.resolve(episode);
      const w = write([...r.value, episode.value]);
      return Promise.resolve(w.ok ? ok(episode.value) : w);
    },
    updateEpisode(id, input) {
      const r = read();
      if (!r.ok) return Promise.resolve(r);
      const existing = r.value.find((e) => e.id === id);
      if (!existing) return Promise.resolve(err("not_found"));
      const episode = build(input, id, existing.created_at);
      if (!episode.ok) return Promise.resolve(episode);
      const w = write(r.value.map((e) => (e.id === id ? episode.value : e)));
      return Promise.resolve(w.ok ? ok(episode.value) : w);
    },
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
