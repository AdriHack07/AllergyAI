import type { ContextSnapshot } from "core";
import type { ContextRequest } from "./types.js";

/** Provider cache (AAI-007). In-memory here; the Postgres implementation is AAI-023. */
export interface ContextCache {
  get(key: string): Promise<ContextSnapshot | null>;
  /** ttlMs null = keep (archive data never changes). */
  set(key: string, value: ContextSnapshot, ttlMs: number | null): Promise<void>;
}

/** Key: rounded lat/lon (2 dp) + UTC hour + variable set (DECISIONS D5). */
export function cacheKey(request: ContextRequest): string {
  const hour = new Date(request.at).toISOString().slice(0, 13);
  const vars = [...request.variables].sort().join(",");
  return `${request.lat.toFixed(2)},${request.lon.toFixed(2)}|${hour}|${vars}`;
}

export function createMemoryCache(now: () => number = Date.now): ContextCache {
  const entries = new Map<
    string,
    { value: ContextSnapshot; expires: number | null }
  >();
  return {
    get(key) {
      const e = entries.get(key);
      if (!e) return Promise.resolve(null);
      if (e.expires !== null && e.expires <= now()) {
        entries.delete(key);
        return Promise.resolve(null);
      }
      return Promise.resolve(e.value);
    },
    set(key, value, ttlMs) {
      entries.set(key, {
        value,
        expires: ttlMs === null ? null : now() + ttlMs,
      });
      return Promise.resolve();
    },
  };
}
