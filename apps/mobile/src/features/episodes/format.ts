import { SYMPTOMS } from "core";
import type { TFunction } from "i18next";
import type { Locale } from "../../i18n";
import { dateTag, uses24Hours } from "../../i18n/region";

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
    text: new Intl.DateTimeFormat(dateTag(locale), {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(y, m - 1, d)),
  };
}

/** "9:41 AM" or "09:41", as the phone is set. */
function clock(tag: string): Intl.DateTimeFormatOptions {
  return uses24Hours(tag)
    ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
    : { hour: "numeric", minute: "2-digit", hour12: true };
}

/** Clock time, in the given time zone or else the device's. */
export function formatTime(
  iso: string,
  locale: Locale,
  timezone?: string,
): string {
  const tag = dateTag(locale);
  const parts = clock(tag);
  try {
    return new Intl.DateTimeFormat(tag, {
      ...parts,
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    // An unknown zone name (old import).
    return new Intl.DateTimeFormat(tag, parts).format(new Date(iso));
  }
}

/** "9:41 AM", with the date in front when it was on another day: "3 Dec, 9:41 AM". */
export function startText(at: Date, now: Date, locale: Locale): string {
  const time = formatTime(at.toISOString(), locale);
  if (localDayKey(at) === localDayKey(now)) return time;
  const day = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
  }).format(at);
  return `${day}, ${time}`;
}

/** Date and time in the browser's / device's time zone. */
export function formatDateTime(iso: string, locale: Locale): string {
  const tag = dateTag(locale);
  return new Intl.DateTimeFormat(tag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...clock(tag),
  }).format(new Date(iso));
}

/** "45 min", "9 h", "1 h 30 min". */
export function durationText(minutes: number, t: TFunction): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [
    ...(hours > 0 ? [t("log.hours", { count: hours })] : []),
    ...(rest > 0 || hours === 0 ? [t("log.minutes", { count: rest })] : []),
  ].join(" ");
}

export function symptomLabel(code: string, locale: Locale): string {
  return SYMPTOMS.find((s) => s.code === code)?.label[locale] ?? code;
}
