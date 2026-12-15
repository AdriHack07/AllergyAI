import type { ContextSnapshot } from "core";
import { cacheKey } from "./cache.js";
import type {
  ContextRequest,
  ContextVariable,
  ProviderError,
  WeatherProvider,
} from "./types.js";

/** Bump when the stored snapshot shape or the variable set changes. */
export const SNAPSHOT_VERSION = "snapshot-1";
export const SNAPSHOT_VARIABLES: readonly ContextVariable[] = [
  "weather",
  "pollen",
  "air_quality",
];

/** What the context-snapshot service stores in public.context_snapshots (AAI-023). */
export interface SnapshotRecord {
  status: "ok" | "partial" | "unavailable";
  /** The validated ContextSnapshot; for "unavailable" it carries the reason. */
  variables: ContextSnapshot;
  reason: string | null;
  source: string | null;
  attribution: string | null;
  fetched_at: string;
  provider_version: string;
  request_hash: string;
}

export interface SnapshotEpisode {
  started_at: string;
  /** Already rounded to 2 dp (DB check constraint), or null. */
  location: { lat: number; lon: number } | null;
}

/** Stable sha256 of what was asked for: same inputs, same hash (reproducibility). */
export async function requestHash(
  request: ContextRequest,
  providerName: string,
): Promise<string> {
  const canonical = JSON.stringify({
    key: cacheKey(request),
    provider: providerName,
    version: SNAPSHOT_VERSION,
  });
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const reasonFor = (
  e: ProviderError,
): "rate_limited" | "provider_unavailable" =>
  e.kind === "rate_limited" ? "rate_limited" : "provider_unavailable";

/**
 * Fetches context for one episode and shapes the stored record. Never throws: a provider
 * failure becomes status "unavailable" with a reason, and the episode itself is untouched.
 * "partial" = weather present but pollen or air quality missing.
 */
export async function buildSnapshot(
  episode: SnapshotEpisode,
  provider: WeatherProvider,
  now: () => Date = () => new Date(),
): Promise<SnapshotRecord> {
  const fetched_at = now().toISOString();
  if (!episode.location) {
    return {
      status: "unavailable",
      variables: { status: "unavailable", reason: "no_location" },
      reason: "no_location",
      source: null,
      attribution: null,
      fetched_at,
      provider_version: SNAPSHOT_VERSION,
      request_hash: "",
    };
  }
  const request: ContextRequest = {
    lat: episode.location.lat,
    lon: episode.location.lon,
    at: episode.started_at,
    variables: SNAPSHOT_VARIABLES,
  };
  const request_hash = await requestHash(request, provider.name);
  let result: Awaited<ReturnType<WeatherProvider["getContext"]>>;
  try {
    result = await provider.getContext(request);
  } catch {
    result = { ok: false, error: { kind: "server_error", status: 0 } };
  }
  if (!result.ok || result.value.status === "unavailable") {
    const reason = result.ok
      ? result.value.status === "unavailable"
        ? result.value.reason
        : "provider_unavailable"
      : reasonFor(result.error);
    return {
      status: "unavailable",
      variables: { status: "unavailable", reason },
      reason,
      source: null,
      attribution: null,
      fetched_at,
      provider_version: SNAPSHOT_VERSION,
      request_hash,
    };
  }
  const v = result.value;
  const partial =
    v.pollen_status !== undefined && v.pollen_status !== "ok"
      ? true
      : v.european_aqi === null;
  return {
    status: partial ? "partial" : "ok",
    variables: v,
    reason: partial
      ? v.pollen_status && v.pollen_status !== "ok"
        ? `pollen_${v.pollen_status}`
        : "air_quality_missing"
      : null,
    source: v.source,
    attribution: v.attribution,
    fetched_at,
    provider_version: v.provider_version ?? SNAPSHOT_VERSION,
    request_hash,
  };
}
