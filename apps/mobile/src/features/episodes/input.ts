import type { EpisodeInput, StoredEpisode } from "../../backend";

/** The part of a stored episode a screen may send back to change it. */
export function episodeInputOf(e: StoredEpisode): EpisodeInput {
  return {
    started_at: e.started_at,
    timezone: e.timezone,
    severity: e.severity,
    duration_minutes: e.duration_minutes,
    onset_to_peak_minutes: e.onset_to_peak_minutes,
    symptoms: e.symptoms,
    exposures: e.exposures,
    exposures_noted: e.exposures_noted,
    notes: e.notes,
    location: e.location,
    context: e.context,
    red_flag_rules: e.red_flag_rules,
  };
}
