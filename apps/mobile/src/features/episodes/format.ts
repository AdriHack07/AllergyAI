import { HIGH_POLLEN, POLLEN_TYPES, POOR_AQI, SYMPTOMS } from "core";
import type { ContextSnapshot } from "core";
import type { Locale } from "../../i18n";
import type { StoredEpisode } from "../../backend";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day "YYYY-MM-DD" of an instant, in the device's time zone. */
export function localDayKey(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type DayLabel =
  { kind: "today" } | { kind: "yesterday" } | { kind: "date"; text: string };

export function dayLabel(dayKey: string, locale: Locale, now: Date): DayLabel {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey === localDayKey(now)) return { kind: "today" };
  if (dayKey === localDayKey(yesterday)) return { kind: "yesterday" };
  const [y, m, d] = dayKey.split("-").map(Number) as [number, number, number];
  return {
    kind: "date",
    text: new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(y, m - 1, d)),
  };
}

export interface DayGroup {
  dayKey: string;
  episodes: StoredEpisode[];
}

/** Groups episodes by local day, newest day first and newest episode first. */
export function groupByDay(episodes: readonly StoredEpisode[]): DayGroup[] {
  const sorted = [...episodes].sort((a, b) =>
    b.started_at.localeCompare(a.started_at),
  );
  const groups: DayGroup[] = [];
  for (const episode of sorted) {
    const key = localDayKey(new Date(episode.started_at));
    const last = groups[groups.length - 1];
    if (last?.dayKey === key) last.episodes.push(episode);
    else groups.push({ dayKey: key, episodes: [episode] });
  }
  return groups;
}

export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Date and time in the browser's / device's time zone. */
export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function symptomLabel(code: string, locale: Locale): string {
  return SYMPTOMS.find((s) => s.code === code)?.label[locale] ?? code;
}

export type TopContext =
  { kind: "pollen"; type: (typeof POLLEN_TYPES)[number] } | { kind: "poorAir" };

/**
 * The one notable thing recorded around an episode, for its timeline row: the pollen
 * type furthest above its "high" threshold, else poor air. It says what was present,
 * not that it is related to the symptoms.
 */
export function topContext(context: ContextSnapshot | null): TopContext | null {
  if (context?.status !== "ok") return null;
  const grains = context.pollen_grains_m3;
  if (grains) {
    const ratio = (t: (typeof POLLEN_TYPES)[number]) =>
      grains[t] / HIGH_POLLEN[t];
    const [type] = POLLEN_TYPES.filter((t) => ratio(t) >= 1).sort(
      (a, b) => ratio(b) - ratio(a),
    );
    if (type) return { kind: "pollen", type };
  }
  return context.european_aqi !== null && context.european_aqi >= POOR_AQI
    ? { kind: "poorAir" }
    : null;
}
