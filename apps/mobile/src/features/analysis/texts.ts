import type { Analysis, Factor, Share } from "core";
import type { TFunction } from "i18next";
import type { Locale } from "../../i18n";
import { dateTag } from "../../i18n/region";
import { fromContext } from "../context/Attribution";

export const WEEK_OPTIONS = [4, 8, 12] as const;
export type Weeks = (typeof WEEK_OPTIONS)[number];

/** Link parameters are strings from outside; anything unknown means the default. */
export function weeksFrom(value: string | undefined): Weeks {
  return WEEK_OPTIONS.find((w) => String(w) === value) ?? 8;
}

export const episodesText = (s: Share, t: TFunction) =>
  t("analysis.ofEpisodes", { with: s.with, count: s.known });

/** Only measured factors can be known on a day without an entry. */
export const comparesUnlogged = (triggerId: string, withUnlogged: boolean) =>
  withUnlogged && fromContext(triggerId);

export const otherDaysText = (
  { triggerId, otherDays: s }: Pick<Factor, "triggerId" | "otherDays">,
  withUnlogged: boolean,
  t: TFunction,
) =>
  s.known === 0
    ? t("analysis.noFineDays")
    : comparesUnlogged(triggerId, withUnlogged)
      ? t("analysis.ofOtherDays", { with: s.with, count: s.known })
      : t("analysis.ofFineDays", { with: s.with, count: s.known });

/** "2 Mar to 14 Apr" in the reader's language. */
export function windowText(
  window: Analysis["window"],
  locale: Locale,
  t: TFunction,
): string {
  const day = new Intl.DateTimeFormat(dateTag(locale), {
    day: "numeric",
    month: "short",
  });
  return t("analysis.window", {
    start: day.format(new Date(window.start)),
    end: day.format(new Date(window.end)),
  });
}
