import {
  FunctionRegion,
  type PostgrestError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import {
  ContextSnapshot,
  detectRedFlags,
  err,
  HypothesisReport,
  ok,
  type Result,
} from "core";
import { z } from "zod";
import { createAccountApi } from "./account";
import {
  StoredEpisode,
  type Backend,
  type BackendError,
  type EpisodeInput,
  type ReportApi,
  type ReportFailure,
  StoredReport,
} from "./types";
import { allRows } from "./pages";
import { removeEpisodePhotos } from "./photos";
import { isWaiting } from "./contextLookup";
import { SnapshotRequests, type SnapshotOutcome } from "./snapshotRequests";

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

/**
 * The stored context snapshot, if valid; anything malformed shows as "no context". So does
 * a snapshot left over from before the place was removed or added by an edit.
 */
function snapshotOf(row: EpisodeRow): ContextSnapshot | null {
  if (row.location_lat === null) return null;
  const parsed = ContextSnapshot.safeParse(row.context_snapshots?.variables);
  if (!parsed.success) return null;
  const stale =
    parsed.data.status === "unavailable" &&
    parsed.data.reason === "no_location";
  return stale ? null : parsed.data;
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

async function requestSnapshot(
  client: SupabaseClient,
  episodeId: string,
): Promise<SnapshotOutcome> {
  const response: { data: unknown; error: unknown } =
    await client.functions.invoke(
      "context-snapshot",
      // Health data stays in the EU (DECISIONS D2).
      { body: { episode_id: episodeId }, region: FunctionRegion.EuCentral1 },
    );
  const { data, error } = response;
  if (!error)
    return (data as { created?: boolean } | null)?.created
      ? "stored"
      : "unchanged";
  // Deleted meanwhile: there is nothing left to try.
  const reply = (error as { context?: unknown }).context;
  return reply instanceof Response && reply.status === 404
    ? "unchanged"
    : "failed";
}

const Generated = z.object({ id: z.string(), report: HypothesisReport });

const REPORT_FAILURES: Partial<Record<number, ReportFailure>> = {
  403: "consent_required",
  409: "no_episodes",
  429: "rate_limited",
};

/** Reads stored reports (owner-only RLS) and asks generate-report for new ones. */
export function createReportApi(client: SupabaseClient): ReportApi {
  const read = async (id?: string) => {
    const rows = client.from("reports").select("report, created_at");
    const { data, error } = await (
      id === undefined
        ? rows.order("created_at", { ascending: false }).limit(1)
        : rows.eq("id", id)
    ).maybeSingle<{ report: unknown; created_at: string }>();
    const failure: ReportFailure =
      error?.code === "" ? "offline" : "unavailable";
    if (error) return err(failure);
    if (!data) return ok(null);
    const parsed = StoredReport.safeParse({
      report: data.report,
      created_at: new Date(data.created_at).toISOString(),
    });
    return parsed.success ? ok(parsed.data) : err("unavailable" as const);
  };

  return {
    latest: () => read(),
    async generate(locale) {
      const response: { data: unknown; error: unknown } =
        await client.functions.invoke("generate-report", {
          body: { locale },
          region: FunctionRegion.EuCentral1,
        });
      if (response.error) {
        // Without an HTTP reply the request never arrived.
        const reply = (response.error as { context?: unknown }).context;
        return err(
          reply instanceof Response
            ? (REPORT_FAILURES[reply.status] ?? "unavailable")
            : "offline",
        );
      }
      const parsed = Generated.safeParse(response.data);
      if (!parsed.success) return err("unavailable");
      // The server's time decides what counts as newer than this report.
      const stored = await read(parsed.data.id);
      return ok(
        stored.ok && stored.value
          ? stored.value
          : {
              report: parsed.data.report,
              created_at: new Date().toISOString(),
            },
      );
    },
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

  const snapshots = new SnapshotRequests((id) => requestSnapshot(client, id));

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
    // Not awaited: the weather never holds up or fails a save. An edit is always sent,
    // because it may have moved the entry or removed its place.
    if (id !== null || input.location !== null) void snapshots.request(data);
    return getOne(data);
  };

  const listEpisodes = async (): Promise<
    Result<StoredEpisode[], BackendError>
  > => {
    const { data, error } = await allRows((from, to) =>
      client
        .from("episodes")
        .select(SELECT, { count: "exact" })
        .order("created_at")
        .order("id")
        .range(from, to)
        .overrideTypes<EpisodeRow[], { merge: false }>(),
    );
    if (error) return err(mapPostgrestError(error));
    const episodes = data.map(rowToEpisode);
    return episodes.every((e) => e !== null)
      ? ok(episodes.sort((a, b) => b.started_at.localeCompare(a.started_at)))
      : err("storage_corrupt");
  };

  return {
    mode: "supabase",
    reports: createReportApi(client),
    account: createAccountApi(client),
    listEpisodes,
    async retryContext() {
      const stored = await listEpisodes();
      await snapshots.catchUp(
        stored.ok ? stored.value.filter(isWaiting).map((e) => e.id) : [],
      );
    },
    onContextChange: (listener) => snapshots.onChange(listener),
    contextSettled: () => snapshots.settled(),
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
