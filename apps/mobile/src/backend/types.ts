import {
  Episode,
  HypothesisReport,
  type ExportBundle,
  type Result,
} from "core";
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

/**
 * "mock": the public demo. "local": the store release without a server (DECISIONS D28),
 * where entries stay on the phone and weather comes from Open-Meteo. "supabase": accounts.
 */
export type BackendMode = "mock" | "local" | "supabase";

/** EXPO_PUBLIC_BACKEND, read once per call so tests can change it. Default: Supabase. */
export function buildMode(
  value = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): BackendMode {
  return value === "mock" || value === "local" ? value : "supabase";
}

/** True when everything the app knows is stored on this device. */
export const isOnDevice = (mode: BackendMode): boolean => mode !== "supabase";

/** A report as the server stored it (AAI-029, accounts only). */
export const StoredReport = z.object({
  report: HypothesisReport,
  created_at: z.iso.datetime({ offset: true }),
});
export type StoredReport = z.infer<typeof StoredReport>;

export type ReportFailure =
  | "consent_required"
  | "no_episodes"
  /** The daily limit (DECISIONS D4). */
  | "rate_limited"
  | "offline"
  | "unavailable";

/** Reports written and kept by the server. */
export interface ReportApi {
  /** The newest stored report, or null. */
  latest(): Promise<Result<StoredReport | null, ReportFailure>>;
  generate(locale: "en" | "de"): Promise<Result<StoredReport, ReportFailure>>;
}

export type AccountFailure = "offline" | "unavailable";

/** The person's rights over what the server holds (AAI-032, AAI-033; accounts only). */
export interface AccountApi {
  /** Everything stored about them, plus entries still waiting on this device. */
  exportData(): Promise<Result<ExportBundle, AccountFailure>>;
  /** Deletes the account and signs this device out. Safe to repeat. */
  deleteAccount(): Promise<Result<null, AccountFailure>>;
}

/**
 * Data access for the app (DECISIONS D13 "Mock backend"). Screens only talk to
 * this interface; the implementation is chosen at build time by EXPO_PUBLIC_BACKEND.
 */
export interface Backend {
  readonly mode: BackendMode;
  /** Only with accounts; on-device builds draft reports themselves. */
  readonly reports?: ReportApi;
  readonly account?: AccountApi;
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
  /** Looks up weather again for entries logged while it couldn't be reached. */
  retryContext?(): Promise<void>;
  /** Runs `listener` when a lookup completed a stored entry. Returns the way to stop. */
  onContextChange?(listener: () => void): () => void;
  /** Resolves once no lookup is running (tests). */
  contextSettled?(): Promise<void>;
}
