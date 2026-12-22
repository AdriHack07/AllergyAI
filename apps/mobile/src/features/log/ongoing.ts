import type { StoredEpisode } from "../../backend";

const DAY_MS = 86_400_000;

/** The newest episode of the last 24 hours without an end, or null. */
export function findOngoing(
  episodes: readonly StoredEpisode[],
  now: Date,
): StoredEpisode | null {
  const open = episodes.filter((e) => {
    const age = now.getTime() - Date.parse(e.started_at);
    return e.duration_minutes === null && age >= 0 && age < DAY_MS;
  });
  return open.reduce<StoredEpisode | null>(
    (newest, e) =>
      newest === null ||
      Date.parse(e.started_at) > Date.parse(newest.started_at)
        ? e
        : newest,
    null,
  );
}
