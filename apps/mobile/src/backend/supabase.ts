import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { ContextSnapshot, detectRedFlags, err, ok, type Result } from "core";
import {
  StoredEpisode,
  type Backend,
  type BackendError,
  type EpisodeInput,
} from "./types";
import { removeEpisodePhotos } from "./photos";

const SELECT = `id, started_at, timezone, duration_minutes, severity, onset_to_peak_minutes,
  location_lat, location_lon, location_source, notes, red_flag, created_at, updated_at,
  episode_symptoms(symptom_code), episode_exposures(category, item, free_text),
  context_snapshots(variables)`;

interface EpisodeRow {
  id: string;
  /** One-to-one embed (AAI-023); absent in rows from older selects. */
  context_snapshots?: { variables: unknown } | null;
  started_at: string;
  timezone: string;
  duration_minutes: number | null;
  severity: number;
  onset_to_peak_minutes: number | null;
  /** PostgREST may send `numeric` as a number or a string. */
  location_lat: number | string | null;
  location_lon: number | string | null;
  location_source: string | null;
  notes: string;
  red_flag: boolean;
  created_at: string;
  updated_at: string;
  episode_symptoms: { symptom_code: string }[];
  episode_exposures: {
    category: string;
    item: string;
    free_text: string | null;
  }[];
}

/** The stored context snapshot, if valid; anything malformed shows as "no context". */
function snapshotOf(row: EpisodeRow): ContextSnapshot | null {
  const parsed = ContextSnapshot.safeParse(row.context_snapshots?.variables);
  return parsed.success ? parsed.data : null;
}

/** Maps a row to the app model; red-flag rules are re-derived deterministically from the data. */
export function rowToEpisode(row: EpisodeRow): StoredEpisode | null {
  const symptoms = row.episode_symptoms.map((s) => s.symptom_code).sort();
  const { rule_ids } = detectRedFlags({
    symptoms,
    severity: row.severity,
    onset_to_peak_minutes: row.onset_to_peak_minutes,
    notes: row.notes,
  });
  const parsed = StoredEpisode.safeParse({
    id: row.id,
    started_at: new Date(row.started_at).toISOString(),
    timezone: row.timezone,
    severity: row.severity,
    duration_minutes: row.duration_minutes,
    onset_to_peak_minutes: row.onset_to_peak_minutes,
    symptoms,
    exposures: row.episode_exposures.map((e) => ({
      category: e.category,
      item: e.item,
      ...(e.free_text ? { free_text: e.free_text } : {}),
    })),
    notes: row.notes,
    location:
      row.location_lat !== null &&
      row.location_lon !== null &&
      row.location_source !== null
        ? {
            lat: Number(row.location_lat),
            lon: Number(row.location_lon),
            source: row.location_source,
          }
        : null,
    context: snapshotOf(row),
    red_flag: row.red_flag || rule_ids.length > 0,
    red_flag_rules: rule_ids,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

export function mapPostgrestError(error: PostgrestError): BackendError {
  // postgrest-js reports a failed fetch (no connection, DNS, timeout) with an empty code.
  if (error.code === "") return "offline";
  if (error.code === "P0002" || error.code === "PGRST116") return "not_found";
  if (["23514", "22P02", "23502", "22003", "23505"].includes(error.code))
    return "invalid_input";
  return "storage_unavailable";
}

/** Payload for public.save_episode (supabase/migrations/*_save_episode.sql). */
export function toPayload(input: EpisodeInput, idempotencyKey?: string) {
  return {
    client_idempotency_key: idempotencyKey ?? null,
    started_at: input.started_at,
    timezone: input.timezone,
    duration_minutes: input.duration_minutes,
    severity: input.severity,
    onset_to_peak_minutes: input.onset_to_peak_minutes,
    location: input.location,
    notes: input.notes,
    red_flag: input.red_flag_rules.length > 0,
    symptoms: input.symptoms,
    exposures: input.exposures,
  };
}

/**
 * Supabase backend (AAI-016/017). Row Level Security limits every call to the signed-in user.
 * Takes the client as a parameter so it stays free of React Native imports (integration tests).
 */
export function createSupabaseBackend(client: SupabaseClient | null): Backend {
  if (!client) {
    const notConfigured = () => Promise.resolve(err("not_configured" as const));
    return {
      mode: "supabase",
      listEpisodes: notConfigured,
      getEpisode: notConfigured,
      createEpisode: notConfigured,
      updateEpisode: notConfigured,
      deleteEpisode: notConfigured,
    };
  }

  const getOne = async (
    id: string,
  ): Promise<Result<StoredEpisode, BackendError>> => {
    const { data, error } = await client
      .from("episodes")
      .select(SELECT)
      .eq("id", id)
      .maybeSingle<EpisodeRow>();
    if (error) return err(mapPostgrestError(error));
    if (!data) return err("not_found");
    const episode = rowToEpisode(data);
    return episode ? ok(episode) : err("storage_corrupt");
  };

  const save = async (
    id: string | null,
    input: EpisodeInput,
    idempotencyKey?: string,
  ): Promise<Result<StoredEpisode, BackendError>> => {
    const response = await client
      .rpc("save_episode", {
        p_id: id,
        payload: toPayload(input, idempotencyKey),
      })
      .overrideTypes<string | null, { merge: false }>();
    const { data, error } = response;
    if (error) return err(mapPostgrestError(error));
    if (typeof data !== "string") return err("storage_corrupt");
    return getOne(data);
  };

  return {
    mode: "supabase",
    async listEpisodes() {
      const { data, error } = await client
        .from("episodes")
        .select(SELECT)
        .order("started_at", { ascending: false })
        .overrideTypes<EpisodeRow[], { merge: false }>();
      if (error) return err(mapPostgrestError(error));
      const episodes = data.map(rowToEpisode);
      return episodes.every((e) => e !== null)
        ? ok(episodes)
        : err("storage_corrupt");
    },
    getEpisode: getOne,
    createEpisode: (input, options) =>
      save(null, input, options?.idempotencyKey),
    updateEpisode: (id, input) => save(id, input),
    async deleteEpisode(id) {
      // Photos first: if any remain, the entry stays and the deletion can be repeated.
      const photos = await removeEpisodePhotos(client, id);
      if (!photos.ok)
        return err(
          photos.error === "offline" ? "offline" : "storage_unavailable",
        );
      const { data, error } = await client
        .from("episodes")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) return err(mapPostgrestError(error));
      return data.length > 0 ? ok(null) : err("not_found");
    },
  };
}
