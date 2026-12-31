import { isOnDevice, type Backend } from "../backend";
import type { KeyValueStore } from "../backend/mock";
import type { CheckInStore } from "../checkins/store";
import { quickSymptoms } from "../features/log/symptoms";
import { deviceTimezone } from "../features/log/form";
import type { Profile } from "../profile";
import { symptomLabel } from "../features/episodes/format";
import { detectRedFlags, isSymptomCode, type RoundedLocation } from "core";
import {
  WidgetLog,
  type WidgetBridge,
  type WidgetContent,
  type WidgetLabels,
} from "./types";

/** Ids of widget logs already stored, so a crash halfway never stores one twice. */
export const IMPORTED_KEY = "allergyai.widget.v1.imported";
const REMEMBER = 200;

const NO_CONSENT: Pick<WidgetContent, "ready" | "symptoms" | "pending"> = {
  ready: false,
  symptoms: [],
  pending: [],
};
const START = {
  step: "question",
  level: 0,
  savedLabel: "",
  savedTime: "",
} as const;

export interface SyncDeps {
  bridge: WidgetBridge;
  backend: Backend;
  checkIns: CheckInStore;
  store: KeyValueStore;
  /** Health-data consent is active. */
  allowed: boolean;
  labels: WidgetLabels;
  profile: Pick<Profile, "home" | "locale">;
}

function readImported(store: KeyValueStore): string[] {
  try {
    const raw: unknown = JSON.parse(store.getItem(IMPORTED_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function homeLocation(home: Profile["home"]): RoundedLocation | null {
  return home ? { lat: home.lat, lon: home.lon, source: "home" } : null;
}

/** False only when a later try could still work; the log then stays with the widget. */
async function storeLog(log: WidgetLog, deps: SyncDeps): Promise<boolean> {
  const timezone = log.timezone || deviceTimezone();
  const location = homeLocation(deps.profile.home);
  if (log.level === 0) {
    // As on Today: check-ins have no server table yet (AAI-044).
    if (!isOnDevice(deps.backend.mode)) return true;
    const r = await deps.checkIns.create({
      checked_at: log.at,
      timezone,
      exposures: [],
      location,
    });
    return r.ok || r.error === "invalid_input";
  }
  if (!isSymptomCode(log.symptom)) return true;
  const facts = {
    symptoms: [log.symptom],
    severity: log.level,
    onset_to_peak_minutes: null,
    notes: "",
  };
  const r = await deps.backend.createEpisode(
    {
      ...facts,
      started_at: log.at,
      timezone,
      duration_minutes: null,
      exposures: [],
      location,
      context: null,
      red_flag_rules: detectRedFlags(facts).rule_ids,
    },
    { idempotencyKey: log.id },
  );
  return r.ok || r.error === "invalid_input";
}

/**
 * Stores what was logged in the widget, then refreshes the widget. Without consent nothing
 * is stored: waiting logs are dropped and the widget only opens the app.
 * Returns how many logs were stored.
 */
export async function syncWidget(deps: SyncDeps): Promise<number> {
  const { bridge, store, labels, profile } = deps;
  const base = { ...START, labels, locale: profile.locale };
  if (!deps.allowed) {
    await bridge.write({ ...base, ...NO_CONSENT });
    return 0;
  }

  const imported = readImported(store);
  const waiting = async () =>
    (await bridge.readPending()).flatMap((raw) => {
      const log = WidgetLog.safeParse(raw);
      return log.success && !imported.includes(log.data.id) ? [log.data] : [];
    });
  let stored = 0;
  for (const log of await waiting()) {
    if (!(await storeLog(log, deps))) continue;
    imported.push(log.id);
    store.setItem(IMPORTED_KEY, JSON.stringify(imported.slice(-REMEMBER)));
    stored += 1;
  }

  const episodes = await deps.backend.listEpisodes();
  const symptoms = quickSymptoms(episodes.ok ? episodes.value : [], [], 4);
  await bridge.write({
    ...base,
    ready: true,
    symptoms: symptoms.map((code) => ({
      code,
      label: symptomLabel(code, profile.locale),
    })),
    // Read again: something may have been tapped in the meantime.
    pending: await waiting(),
  });
  return stored;
}
