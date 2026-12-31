/** Call limits on public.take_quota, shared by the functions that cost money upstream. */
import type { SupabaseClient } from "@supabase/supabase-js";

/** Counts one use of `bucket`; false when the limit is reached or can't be checked. */
export type TakeQuota = (
  bucket: string,
  max: number,
  ttlSeconds: number,
) => Promise<boolean>;

export function createQuota(admin: SupabaseClient): TakeQuota {
  return async (bucket, max, ttlSeconds) => {
    const response = await admin.rpc("take_quota", {
      p_bucket: bucket,
      p_max: max,
      p_ttl_seconds: ttlSeconds,
    });
    return !response.error && response.data === true;
  };
}

/** One use of the bucket `<name>:<UTC day>`. */
export const takeDailyQuota = (
  takeQuota: TakeQuota,
  name: string,
  max: number,
  now: () => number = Date.now,
): Promise<boolean> =>
  takeQuota(
    `${name}:${new Date(now()).toISOString().slice(0, 10)}`,
    max,
    24 * 3600,
  );

/**
 * Every call to Open-Meteo counts against one daily limit, whichever function makes it, so
 * the bill can't run away. Over the limit it answers 429 without calling.
 */
export const quotaFetch =
  (
    takeQuota: TakeQuota,
    max: number,
    doFetch: typeof fetch = (url, init) => globalThis.fetch(url, init),
    now: () => number = Date.now,
  ) =>
  async (url: string, init: { signal: AbortSignal }): Promise<Response> =>
    (await takeDailyQuota(takeQuota, "u", max, now))
      ? doFetch(url, init)
      : new Response(null, { status: 429 });
