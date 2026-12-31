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

const asHomeDays = (
  { home, provider }: HomeDaysRequest,
  days: DayRecord[],
): HomeDays | null =>
  !provider || days.length === 0
    ? null
    : {
        home,
        days,
        source: provider.name,
        attribution: provider.attribution ?? provider.name,
      };

const dayBefore = ({ now, timezone }: HomeDaysRequest, n: number) =>
  dayKeyIn(new Date(now.getTime() - n * DAY_MS).toISOString(), timezone);

const recent = (request: HomeDaysRequest): DayRecord[] =>
  saved(request).filter((d) => d.date >= dayBefore(request, KEEP_DAYS));

/** What is already on the phone, without asking anyone. */
export const cachedHomeDays = (request: HomeDaysRequest): HomeDays | null =>
  asHomeDays(request, recent(request));

/**
 * Pollen, weather and air quality at home for each of the last 90 days, up to yesterday
 * (AAI-151). Asks only for days it doesn't have yet, so usually one short request a day.
 * Without an answer it returns what is already on the phone.
 */
export async function loadHomeDays(
  request: HomeDaysRequest,
): Promise<HomeDays | null> {
  const { home, timezone, provider, store } = request;
  if (!provider?.getDays) return null;
  let days = recent(request);
  const have = new Set(days.map((d) => d.date));
  let from: string | null = null;
  for (let n = KEEP_DAYS; n >= 1 && from === null; n--)
    if (!have.has(dayBefore(request, n))) from = dayBefore(request, n);
  if (from !== null) {
    const r = await provider.getDays({
      ...home,
      timezone,
      from,
      to: dayBefore(request, 1),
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
  return asHomeDays(request, days);
}
