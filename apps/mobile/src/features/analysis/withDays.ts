import { withHomeDays, type CheckIn, type HomeDays } from "core";
import type { StoredEpisode } from "../../backend";
import { dayKeyIn } from "../history/calendar";

/** Entries that know the whole day around them, where the air at home is known. */
export const entriesWithDays = (
  entries: {
    episodes: readonly StoredEpisode[];
    checkIns: readonly CheckIn[];
  },
  homeDays: HomeDays | null,
) => ({
  episodes: withHomeDays(entries.episodes, homeDays, (e) =>
    dayKeyIn(e.started_at, e.timezone),
  ),
  checkIns: withHomeDays(entries.checkIns, homeDays, (c) =>
    dayKeyIn(c.checked_at, c.timezone),
  ),
  homeDays,
});
