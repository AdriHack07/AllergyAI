/**
 * Calendar arithmetic for History (FLOW-V2.md §5). Days are "YYYY-MM-DD" keys, so
 * nothing here depends on the device's clock or daylight-saving changes.
 */
import type { CheckIn } from "core";
import type { StoredEpisode } from "../../backend";
import { toLevel, type Level } from "../../components/Face";

const DAY_MS = 86_400_000;
const formats = new Map<string, Intl.DateTimeFormat>();

function dayFormat(timezone: string): Intl.DateTimeFormat {
  let format = formats.get(timezone);
  if (!format) {
    const parts = {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    } as const;
    try {
      format = new Intl.DateTimeFormat("en-US", {
        ...parts,
        timeZone: timezone,
      });
    } catch {
      // An unknown zone name (old import): the device's own zone is the best guess.
      format = new Intl.DateTimeFormat("en-US", parts);
    }
    formats.set(timezone, format);
  }
  return format;
}

/** Calendar day of an instant where it was logged. */
export function dayKeyIn(iso: string, timezone: string): string {
  const parts = dayFormat(timezone).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const toUtc = (key: string) => new Date(`${key}T00:00:00Z`);
const fromUtc = (date: Date) => date.toISOString().slice(0, 10);

/** The key as a UTC date, for `Intl` with `timeZone: "UTC"`. */
export const dateOfKey = toUtc;

export function addDays(key: string, days: number): string {
  return fromUtc(new Date(toUtc(key).getTime() + days * DAY_MS));
}

/** The seven days, Monday first, of the week with this day. */
export function weekOf(key: string): string[] {
  const monday = addDays(key, -((toUtc(key).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const monthOf = (key: string) => key.slice(0, 7);

/** First day of the month `months` away from the one with this day. */
export function addMonths(key: string, months: number): string {
  const d = toUtc(key);
  return fromUtc(
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)),
  );
}

/** The month as weeks, Monday first; days of other months are null. */
export function monthGrid(key: string): (string | null)[][] {
  const month = monthOf(key);
  const weeks: (string | null)[][] = [];
  for (
    let week = weekOf(`${month}-01`);
    week.some((d) => monthOf(d) === month);
    week = week.map((d) => addDays(d, 7))
  )
    weeks.push(week.map((d) => (monthOf(d) === month ? d : null)));
  return weeks;
}

export type Entry =
  | { kind: "episode"; day: string; at: string; episode: StoredEpisode }
  | { kind: "fine"; day: string; at: string; checkIn: CheckIn };

/** Everything logged, by day, newest first within a day. */
export function entriesByDay(
  episodes: readonly StoredEpisode[],
  checkIns: readonly CheckIn[],
): Map<string, Entry[]> {
  const entries: Entry[] = [
    ...episodes.map((episode) => ({
      kind: "episode" as const,
      day: dayKeyIn(episode.started_at, episode.timezone),
      at: episode.started_at,
      episode,
    })),
    ...checkIns.map((checkIn) => ({
      kind: "fine" as const,
      day: dayKeyIn(checkIn.checked_at, checkIn.timezone),
      at: checkIn.checked_at,
      checkIn,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const days = new Map<string, Entry[]>();
  for (const entry of entries)
    days.set(entry.day, [...(days.get(entry.day) ?? []), entry]);
  return days;
}

/** How a day looks in the calendar: its strongest episode, fine, or nothing logged. */
export function dayLevel(entries: readonly Entry[] | undefined): Level | null {
  if (!entries || entries.length === 0) return null;
  return toLevel(
    Math.max(
      ...entries.map((e) => (e.kind === "episode" ? e.episode.severity : 0)),
    ),
  );
}
