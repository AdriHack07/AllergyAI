import { Episode, type Result } from "core";
import { z } from "zod";

/** An episode as the app stores it: the core Episode plus server-side fields. */
export const StoredEpisode = Episode.extend({
  red_flag: z.boolean(),
  red_flag_rules: z.array(z.string()),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  /** Saved on this device but not yet on the server (AAI-020 outbox). */
  pending_sync: z.boolean().optional(),
  /** The server rejected it; it stays on this device only (AAI-022 "sync failed"). */
  sync_failed: z.boolean().optional(),
});
export type StoredEpisode = z.infer<typeof StoredEpisode>;

/** What a screen sends to save an episode. Ids and timestamps are set by the backend. */
export type EpisodeInput = Omit<
  StoredEpisode,
  | "id"
  | "red_flag"
  | "created_at"
  | "updated_at"
  | "pending_sync"
  | "sync_failed"
>;

export interface CreateOptions {
  /** Same key twice creates one episode on the server (retries after a lost reply). */
  idempotencyKey?: string;
  /** Demo build only: keep the given (sample) context instead of fetching one. */
  keepContext?: boolean;
}

export type BackendError =
  | "not_found"
  | "invalid_input"
  | "storage_unavailable"
  | "storage_corrupt"
  /** The server couldn't be reached; nothing was changed there. */
  | "offline"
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
    options?: CreateOptions,
  ): Promise<Result<StoredEpisode, BackendError>>;
  updateEpisode(
    id: string,
    input: EpisodeInput,
  ): Promise<Result<StoredEpisode, BackendError>>;
  deleteEpisode(id: string): Promise<Result<null, BackendError>>;
}
