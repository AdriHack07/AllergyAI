/**
 * AAI-032 server export: everything stored about the signed-in user. Reads only through
 * the caller's own client, so Row Level Security keeps other users' rows out.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  episodesCsv,
  err,
  EXPORT_FORMAT_VERSION,
  exportAttribution,
  ExportBundle,
  ok,
  type Result,
} from "core";
import { allRows } from "../../../apps/mobile/src/backend/pages";
import { createSupabaseConsentStore } from "../../../apps/mobile/src/consent/supabase";
import { createSupabaseProfileStore } from "../../../apps/mobile/src/profile/supabase";
import { bearerToken, json } from "../_shared/http";
import { loadDiary } from "../generate-report/repo";

export async function exportData(
  user: SupabaseClient,
  now: Date = new Date(),
): Promise<Result<ExportBundle, "storage_unavailable">> {
  const [diary, profile, consents, reports] = await Promise.all([
    loadDiary(user),
    createSupabaseProfileStore(user).load(),
    createSupabaseConsentStore(user).list(),
    allRows((from, to) =>
      user
        .from("reports")
        .select("created_at, report", { count: "exact" })
        .order("created_at")
        .order("id")
        .range(from, to)
        .overrideTypes<
          { created_at: string; report: unknown }[],
          { merge: false }
        >(),
    ),
  ]);
  if (!diary.ok || !profile.ok || !consents.ok || reports.error)
    return err("storage_unavailable");
  const { episodes, checkIns } = diary.value;
  const p = profile.value;
  const bundle = ExportBundle.safeParse({
    format_version: EXPORT_FORMAT_VERSION,
    exported_at: now.toISOString(),
    source: "server",
    profile: p && {
      locale: p.locale,
      units: p.units,
      timezone: p.timezone,
      home: p.home && {
        lat: p.home.lat,
        lon: p.home.lon,
        place_name: p.home.placeName,
      },
    },
    episodes: [...episodes].sort((a, b) =>
      a.started_at.localeCompare(b.started_at),
    ),
    check_ins: [...checkIns].sort((a, b) =>
      a.checked_at.localeCompare(b.checked_at),
    ),
    reports: reports.data.map((r) => ({
      created_at: new Date(r.created_at).toISOString(),
      report: r.report,
    })),
    consents: consents.value,
    attribution: exportAttribution([...episodes, ...checkIns]),
  });
  return bundle.success ? ok(bundle.data) : err("storage_unavailable");
}

/** `?format=csv` returns the episodes as CSV; otherwise the full JSON. */
export function createExportHandler(
  authenticate: (token: string) => Promise<SupabaseClient | null>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const token = bearerToken(request);
    const user = token ? await authenticate(token) : null;
    if (!user) return json(401, { error: "unauthorized" });
    const result = await exportData(user);
    if (!result.ok) return json(500, { error: result.error });
    return new URL(request.url).searchParams.get("format") === "csv"
      ? new Response(episodesCsv(result.value.episodes), {
          headers: { "content-type": "text/csv; charset=utf-8" },
        })
      : json(200, result.value);
  };
}
