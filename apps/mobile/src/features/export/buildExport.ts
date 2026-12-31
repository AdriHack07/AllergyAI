import {
  EXPORT_FORMAT_VERSION,
  episodesCsv,
  err,
  exportAttribution,
  ExportBundle,
  ok,
  type Result,
} from "core";
import { File, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";
import type { Backend, BackendError } from "../../backend";
import type { Profile } from "../../profile";
import { checkInStore } from "../../checkins/store";
import { loadReminder } from "../../reminders/store";
import { localDayKey } from "../episodes/format";
import { loadReport, reportStore } from "../report/store";

const EXPORT_SOURCE = {
  mock: "demo",
  local: "device",
  supabase: "server",
} as const;

/**
 * AAI-032 on the demo build: everything this browser holds about the user, built from
 * the same Backend the screens use and validated against schemas/export.schema.json.
 * The server export is supabase/functions/export-data.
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
  const reminder = loadReminder();
  const saved = loadReport(reportStore());
  const bundle = ExportBundle.safeParse({
    format_version: EXPORT_FORMAT_VERSION,
    exported_at: now.toISOString(),
    source: EXPORT_SOURCE[backend.mode],
    profile: profile && {
      locale: profile.locale,
      units: profile.units,
      timezone: profile.timezone,
      home: profile.home && {
        lat: profile.home.lat,
        lon: profile.home.lon,
        place_name: profile.home.placeName,
      },
      ...(profile.knownAllergies
        ? { known_allergies: profile.knownAllergies }
        : {}),
    },
    reminder:
      reminder &&
      [reminder.hour, reminder.minute]
        .map((n) => String(n).padStart(2, "0"))
        .join(":"),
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
  // The person's own date: in UTC an export after midnight would carry yesterday's.
  const day = localDayKey(now);
  return kind === "json"
    ? `allergyai-export-${day}.json`
    : `allergyai-episodes-${day}.csv`;
}

export function exportText(bundle: ExportBundle, kind: "json" | "csv"): string {
  return kind === "json"
    ? `${JSON.stringify(bundle, null, 2)}\n`
    : episodesCsv(bundle.episodes);
}

/** Web: download the file. Native: the share sheet. "closed" means the person closed the share sheet. */
export async function saveExport(
  name: string,
  text: string,
  mime: string,
): Promise<"saved" | "closed" | "failed"> {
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
      return "saved";
    }
    // A temporary copy for the share sheet: exports hold health data, so it is removed after.
    const file = new File(Paths.cache, name);
    try {
      file.create({ overwrite: true });
      await file.write(text);
      const result = await Share.share(
        Platform.OS === "ios"
          ? { url: file.uri }
          : { title: name, message: text },
      );
      return result.action === Share.dismissedAction ? "closed" : "saved";
    } finally {
      if (file.exists) file.delete();
    }
  } catch {
    return "failed";
  }
}
