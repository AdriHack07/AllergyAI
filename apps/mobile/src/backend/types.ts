import { Episode, type Result } from "core";
import { z } from "zod";

/** An episode as the app stores it: the core Episode plus server-side fields. */
export const StoredEpisode = Episode.extend({
  red_flag: z.boolean(),
  red_flag_rules: z.array(z.string()),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
});
export type StoredEpisode = z.infer<typeof StoredEpisode>;

/** What a screen sends to save an episode. Ids and timestamps are set by the backend. */
export type EpisodeInput = Omit<
  StoredEpisode,
  "id" | "red_flag" | "created_at" | "updated_at"
>;

export type BackendError =
  | "not_found"
  | "invalid_input"
  | "storage_unavailable"
  | "storage_corrupt"
  | "not_configured";

export type BackendMode = "mock" | "supabase";

/**
 * Data access for the app (DECISIONS D13 "Mock backend"). Screens only talk to
 * this interface; the implementation is chosen at build time by EXPO_PUBLIC_BACKEND.
 */
export interface Backend {
  readonly mode: BackendMode;
  listEpisodes(): Promise<Result<StoredEpisode[], BackendError>>;
  getEpisode(id: string): Promise<Result<StoredEpisode, BackendError>>;
  createEpisode(
    input: EpisodeInput,
  ): Promise<Result<StoredEpisode, BackendError>>;
  updateEpisode(
    id: string,
    input: EpisodeInput,
  ): Promise<Result<StoredEpisode, BackendError>>;
  deleteEpisode(id: string): Promise<Result<null, BackendError>>;
}
