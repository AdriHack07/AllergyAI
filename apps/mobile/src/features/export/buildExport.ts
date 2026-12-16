import {
  EXPORT_FORMAT_VERSION,
  episodesCsv,
  err,
  exportAttribution,
  ExportBundle,
  ok,
  type Result,
} from "core";
import { Platform, Share } from "react-native";
import type { Backend, BackendError } from "../../backend";
import type { Profile } from "../../profile";
import { checkInStore } from "../../checkins/store";
import { loadReport, reportStore } from "../report/store";

/**
 * AAI-032 on the demo build: everything this browser holds about the user, built from
 * the same Backend the screens use and validated against schemas/export.schema.json.
 * The server export (edge function `export-data`) follows with AAI-027.
 */
export async function buildExport(
  backend: Backend,
  profile: Profile | null,
  now: Date = new Date(),
): Promise<Result<ExportBundle, BackendError | "invalid_export">> {
  const episodes = await backend.listEpisodes();
  if (!episodes.ok) return episodes;
  const checkIns = await checkInStore().list();
  if (!checkIns.ok) return err("storage_unavailable");
  const saved = loadReport(reportStore());
  const bundle = ExportBundle.safeParse({
    format_version: EXPORT_FORMAT_VERSION,
    exported_at: now.toISOString(),
    source: backend.mode === "mock" ? "demo" : "server",
    profile: profile && {
      locale: profile.locale,
      units: profile.units,
      timezone: profile.timezone,
      home: profile.home && {
        lat: profile.home.lat,
        lon: profile.home.lon,
        place_name: profile.home.placeName,
      },
    },
    // Oldest first. Parsing drops device-only fields (sync flags).
    episodes: [...episodes.value].sort((a, b) =>
      a.started_at.localeCompare(b.started_at),
    ),
    check_ins: [...checkIns.value].sort((a, b) =>
      a.checked_at.localeCompare(b.checked_at),
    ),
    reports: saved
      ? [{ created_at: saved.created_at, report: saved.report }]
      : [],
    attribution: exportAttribution([...episodes.value, ...checkIns.value]),
  });
  return bundle.success ? ok(bundle.data) : err("invalid_export");
}

export function exportFileName(kind: "json" | "csv", now: Date): string {
  const day = now.toISOString().slice(0, 10);
  return kind === "json"
    ? `allergyai-export-${day}.json`
    : `allergyai-episodes-${day}.csv`;
}

export function exportText(bundle: ExportBundle, kind: "json" | "csv"): string {
  return kind === "json"
    ? `${JSON.stringify(bundle, null, 2)}\n`
    : episodesCsv(bundle.episodes);
}

/** Web: download the file. Native: the share sheet. Returns false if neither worked. */
export async function saveExport(
  name: string,
  text: string,
  mime: string,
): Promise<boolean> {
  try {
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([text], { type: mime }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
      return true;
    }
    await Share.share({ title: name, message: text });
    return true;
  } catch {
    return false;
  }
}
