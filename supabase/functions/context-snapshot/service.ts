/**
 * AAI-023 context-snapshot service. Plain TypeScript with no Deno or React Native APIs, so
 * the edge function (thin wrapper) and the Node integration tests run the same code.
 * Needs a service-role client: it writes public.context_snapshots, which users can only read.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { ContextSnapshot, Coords, err, ok, type Result } from "core";
import {
  buildSnapshot,
  requestHash,
  SNAPSHOT_VARIABLES,
  type ContextCache,
  type SnapshotRecord,
  type WeatherProvider,
} from "providers";

export type SnapshotError = "not_found" | "storage_unavailable";

interface EpisodeRow {
  id: string;
  user_id: string;
  started_at: string;
  location_lat: number | string | null;
  location_lon: number | string | null;
}

/** The row's coordinates, or null when absent (the DB only holds 2 dp). */
function storedCoords(row: EpisodeRow) {
  if (row.location_lat === null || row.location_lon === null) return null;
  const parsed = Coords.safeParse({
    lat: Number(row.location_lat),
    lon: Number(row.location_lon),
  });
  return parsed.success ? parsed.data : null;
}

type StoredSnapshot = Pick<
  SnapshotRecord,
  "status" | "reason" | "request_hash"
>;

/** A failed lookup that may work now; a place without data stays without. */
const retryable = (s: StoredSnapshot) =>
  s.status === "unavailable" &&
  (s.reason === "provider_unavailable" || s.reason === "rate_limited");

/**
 * Creates the one snapshot of an episode. Calling it again keeps the stored one (idempotent),
 * unless the episode's time or place changed or the last lookup failed. A provider failure
 * is stored as status "unavailable"; the episode is never changed.
 */
export async function snapshotEpisode(
  admin: SupabaseClient,
  provider: WeatherProvider,
  episodeId: string,
  now: () => Date = () => new Date(),
): Promise<
  Result<{ created: boolean; status: SnapshotRecord["status"] }, SnapshotError>
> {
  const episode = await admin
    .from("episodes")
    .select("id, user_id, started_at, location_lat, location_lon")
    .eq("id", episodeId)
    .maybeSingle<EpisodeRow>();
  if (episode.error) return err("storage_unavailable");
  if (!episode.data) return err("not_found");
  const e = episode.data;
  const started_at = new Date(e.started_at).toISOString();
  const location = storedCoords(e);

  const existing = await admin
    .from("context_snapshots")
    .select("status, reason, request_hash")
    .eq("episode_id", episodeId)
    .maybeSingle<StoredSnapshot>();
  if (existing.error) return err("storage_unavailable");
  const stored = existing.data;
  if (stored && !retryable(stored)) {
    const hash = location
      ? await requestHash(
          { ...location, at: started_at, variables: SNAPSHOT_VARIABLES },
          provider.name,
        )
      : "";
    if (stored.request_hash === hash)
      return ok({ created: false, status: stored.status });
  }

  const record = await buildSnapshot({ started_at, location }, provider, now);
  const written = await admin
    .from("context_snapshots")
    .upsert(
      { episode_id: e.id, user_id: e.user_id, ...record },
      { onConflict: "episode_id" },
    );
  if (written.error) return err("storage_unavailable");
  return ok({ created: true, status: record.status });
}

/** ContextCache on public.provider_cache (service role). Failures behave like a miss. */
export function createPostgresCache(
  admin: SupabaseClient,
  now: () => number = Date.now,
): ContextCache {
  return {
    async get(key) {
      const { data, error } = await admin
        .from("provider_cache")
        .select("value, expires_at")
        .eq("key", key)
        .maybeSingle<{ value: unknown; expires_at: string | null }>();
      if (error || !data) return null;
      if (data.expires_at !== null && Date.parse(data.expires_at) <= now())
        return null;
      const parsed = ContextSnapshot.safeParse(data.value);
      return parsed.success ? parsed.data : null;
    },
    async set(key, value, ttlMs) {
      await admin.from("provider_cache").upsert({
        key,
        value,
        expires_at:
          ttlMs === null ? null : new Date(now() + ttlMs).toISOString(),
      });
    },
  };
}
