import { DayRecord, type HomeDays, type RoundedCoords } from "core";
import type { WeatherProvider } from "providers";
import { z } from "zod";
import type { KeyValueStore } from "../../backend/mock";
import { dayKeyIn } from "../history/calendar";

/** Deleted with everything else the app stores (APP_STORAGE_PREFIX). */
export const HOME_DAYS_KEY = "allergyai.homeDays.v1";
/** The longest period a report looks at (DEFAULT_WINDOW_DAYS). */
const KEEP_DAYS = 90;
const DAY_MS = 86_400_000;

const Saved = z.object({
  lat: z.number(),
  lon: z.number(),
  timezone: z.string(),
  days: z.array(DayRecord),
});

export interface HomeDaysRequest {
  home: RoundedCoords;
  timezone: string;
  now: Date;
  provider: WeatherProvider | null;
  store: KeyValueStore;
}

function saved({ home, timezone, store }: HomeDaysRequest): DayRecord[] {
  try {
    const raw = store.getItem(HOME_DAYS_KEY);
    const parsed = Saved.safeParse(raw === null ? null : JSON.parse(raw));
    return parsed.success &&
      parsed.data.lat === home.lat &&
      parsed.data.lon === home.lon &&
      parsed.data.timezone === timezone
      ? parsed.data.days
      : [];
  } catch {
    return [];
  }
}

/**
 * Pollen, weather and air quality at home for each of the last 90 days, up to yesterday
 * (AAI-151). Asks only for days it doesn't have yet, so usually one short request a day.
 * Without an answer it returns what is already on the phone.
 */
export async function loadHomeDays(
  request: HomeDaysRequest,
): Promise<HomeDays | null> {
  const { home, timezone, now, provider, store } = request;
  if (!provider?.getDays) return null;
  const dayBefore = (n: number) =>
    dayKeyIn(new Date(now.getTime() - n * DAY_MS).toISOString(), timezone);
  const first = dayBefore(KEEP_DAYS);
  const yesterday = dayBefore(1);
  let days = saved(request).filter((d) => d.date >= first);
  const have = new Set(days.map((d) => d.date));
  let from: string | null = null;
  for (let n = KEEP_DAYS; n >= 1 && from === null; n--)
    if (!have.has(dayBefore(n))) from = dayBefore(n);
  if (from !== null) {
    const r = await provider.getDays({
      ...home,
      timezone,
      from,
      to: yesterday,
    });
    if (r.ok) {
      const fresh = new Set(r.value.map((d) => d.date));
      days = [...days.filter((d) => !fresh.has(d.date)), ...r.value];
      try {
        store.setItem(
          HOME_DAYS_KEY,
          JSON.stringify({ lat: home.lat, lon: home.lon, timezone, days }),
        );
      } catch {
        // Full storage only means asking again next time.
      }
    }
  }
  return days.length === 0
    ? null
    : {
        home,
        days,
        source: provider.name,
        attribution: provider.attribution ?? provider.name,
      };
}
