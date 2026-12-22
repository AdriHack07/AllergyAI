import { err, ok, type ContextSnapshot, type Result } from "core";
import type { ProviderError, WeatherProvider } from "providers";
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

/** Entries looked up again per app start. */
const MAX_RETRIES = 20;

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
function unavailable(error: ProviderError): ContextSnapshot {
  return {
    status: "unavailable",
    reason:
      error.kind === "rate_limited" ? "rate_limited" : "provider_unavailable",
  };
}

export function createMockBackend(
  store: KeyValueStore = browserStore(),
  now: () => Date = () => new Date(),
  /** Simulates the server-side context snapshot (AAI-023) when set. */
  provider: WeatherProvider | null = null,
  mode: "mock" | "local" = "mock",
): Backend {
  /** Attaches weather/pollen/air-quality context for episodes with a location. */
  const withContext = async (input: EpisodeInput): Promise<EpisodeInput> => {
    if (!input.location) return { ...input, context: null };
    if (!provider) return input;
    const r = await provider.getContext({
      lat: input.location.lat,
      lon: input.location.lon,
      at: input.started_at,
      variables: ["weather", "pollen", "air_quality"],
    });
    return { ...input, context: r.ok ? r.value : unavailable(r.error) };
  };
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
    async createEpisode(input, options) {
      const episode = build(
        options?.keepContext ? input : await withContext(input),
        newId(),
        now().toISOString(),
      );
      if (!episode.ok) return episode;
      const r = read();
      if (!r.ok) return r;
      const w = write([...r.value, episode.value]);
      return w.ok ? ok(episode.value) : w;
    },
    async updateEpisode(id, input) {
      const before = read();
      if (!before.ok) return before;
      const existing = before.value.find((e) => e.id === id);
      if (!existing) return err("not_found");
      const sameContext =
        existing.context?.status === "ok" &&
        existing.started_at === input.started_at &&
        JSON.stringify(existing.location) === JSON.stringify(input.location);
      const enriched = sameContext
        ? { ...input, context: existing.context }
        : await withContext(input);
      const episode = build(enriched, id, existing.created_at);
      if (!episode.ok) return episode;
      const r = read();
      if (!r.ok) return r;
      const w = write(r.value.map((e) => (e.id === id ? episode.value : e)));
      return w.ok ? ok(episode.value) : w;
    },
    async retryContext() {
      const before = read();
      if (!provider || !before.ok) return;
      const waiting = before.value
        .filter((e) => e.location && e.context?.status === "unavailable")
        .slice(-MAX_RETRIES);
      for (const episode of waiting) {
        const { context } = await withContext(episode);
        if (context?.status !== "ok") continue;
        const r = read();
        if (!r.ok) return;
        write(
          r.value.map((e) =>
            // Skip an entry that was edited while the lookup ran.
            e.id === episode.id && e.updated_at === episode.updated_at
              ? { ...e, context, updated_at: now().toISOString() }
              : e,
          ),
        );
      }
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
