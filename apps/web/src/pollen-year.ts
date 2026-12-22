import calendar from "./data/pollen-calendar.json" with { type: "json" };
import type { Lang } from "./pages-list.js";

export type Plant = keyof typeof calendar.plants;
export const PLANTS = Object.keys(calendar.plants) as Plant[];

/** Levels 0 to 3 for January to December. */
export const levels = (plant: Plant): readonly number[] =>
  calendar.plants[plant];

/** Month names in the page's language. */
export function monthNames(lang: Lang): string[] {
  const format = new Intl.DateTimeFormat(lang, {
    month: "long",
    timeZone: "UTC",
  });
  return Array.from({ length: 12 }, (_, m) =>
    format.format(new Date(Date.UTC(2026, m, 1))),
  );
}

/** First and last month with at least medium pollen, as month indexes. */
export function mainSeason(plant: Plant): [number, number] {
  const months = levels(plant).flatMap((l, m) => (l >= 2 ? [m] : []));
  return [months[0] ?? 0, months.at(-1) ?? 11];
}
