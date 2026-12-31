import { err, ExportBundle, ok, type Result } from "core";
import { z } from "zod";
import type { KeyValueStore } from "./mock";
import {
  StoredEpisode,
  type AccountApi,
  type Backend,
  type BackendError,
  type EpisodeInput,
} from "./types";

/**
 * AAI-020 offline outbox. New episodes are written to this device first and then sent
 * with a client idempotency key, so a retry after a lost reply never creates a duplicate
 * (public.save_episode returns the existing row). While the server can't be reached the
 * episode stays queued and is shown as "not synced yet".
 */
export const OUTBOX_STORAGE_KEY = "allergyai.outbox.v1";

const QueuedItem = z.object({
  key: z.string().min(1),
  /** Signed-in user who logged it; only that user's session ever sends or shows it. */
  owner: z.string().min(1),
  queued_at: z.iso.datetime(),
  attempts: z.number().int().min(0),
  /** The server rejected it (not a connection problem); kept visible, not retried. */
  failed: z.boolean().default(false),
  episode: StoredEpisode,
});
type QueuedItem = z.infer<typeof QueuedItem>;
const Queue = z.array(QueuedItem);

/** Errors that mean "try again later"; anything else is a real rejection. */
const RETRYABLE: readonly BackendError[] = ["offline", "storage_unavailable"];

export const PENDING_PREFIX = "pending-";

export interface OutboxBackend extends Backend {
  /** Sends queued episodes in order. Stops at the first retryable failure. */
  flush(): Promise<{ synced: number; remaining: number }>;
  pendingCount(): number;
}

/** Who is signed in now (user id), or null. */
export type OwnerFn = () => Promise<string | null> | string | null;

export function createOutboxBackend(
  inner: Backend,
  store: KeyValueStore,
  {
    owner = () => "local",
    now = () => new Date(),
    newKey = defaultKey,
  }: { owner?: OwnerFn; now?: () => Date; newKey?: () => string } = {},
): OutboxBackend {
  /** Every queued item, all users (storage layer only). */
  const readAll = (): QueuedItem[] => {
    try {
      const raw = store.getItem(OUTBOX_STORAGE_KEY);
      if (raw === null) return [];
      const parsed = Queue.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : [];
    } catch {
      return [];
    }
  };
  let current: string | null = null;
  /** The signed-in user's queued items. */
  const read = (): QueuedItem[] =>
    current === null ? [] : readAll().filter((i) => i.owner === current);
  const refreshOwner = async () => {
    current = await owner();
    return current;
  };
  /** Replaces the signed-in user's items and keeps everyone else's. */
  const write = (items: QueuedItem[]): boolean => {
    try {
      const others = readAll().filter((i) => i.owner !== current);
      store.setItem(OUTBOX_STORAGE_KEY, JSON.stringify([...others, ...items]));
      return true;
    } catch {
      return false;
    }
  };
  const remove = (key: string) => write(read().filter((i) => i.key !== key));
  const inputOf = (e: StoredEpisode): EpisodeInput => ({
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
  });

  const toPending = (
    key: string,
    input: EpisodeInput,
  ): Result<StoredEpisode, BackendError> => {
    const at = now().toISOString();
    const parsed = StoredEpisode.safeParse({
      ...input,
      id: `${PENDING_PREFIX}${key}`,
      red_flag: input.red_flag_rules.length > 0,
      created_at: at,
      updated_at: at,
      pending_sync: true,
    });
    return parsed.success ? ok(parsed.data) : err("invalid_input");
  };
  const keyOf = (id: string) =>
    id.startsWith(PENDING_PREFIX) ? id.slice(PENDING_PREFIX.length) : null;
  const newestFirst = (a: StoredEpisode, b: StoredEpisode) =>
    b.started_at.localeCompare(a.started_at);

  const mark = (key: string, change: Partial<QueuedItem>) =>
    write(read().map((i) => (i.key === key ? { ...i, ...change } : i)));
  let flushing: Promise<{ synced: number; remaining: number }> | null = null;
  /** Above 0 while the account is exported or deleted: nothing may be sent meanwhile. */
  let held = 0;
  const holding = async <T>(task: () => Promise<T>): Promise<T> => {
    held += 1;
    try {
      await flushing;
      await refreshOwner();
      return await task();
    } finally {
      held -= 1;
    }
  };
  const flushOnce = async (skipKey?: string) => {
    await refreshOwner();
    let count = 0;
    for (const item of read()) {
      if (item.failed || item.key === skipKey) continue;
      const r = await inner.createEpisode(inputOf(item.episode), {
        idempotencyKey: item.key,
      });
      if (r.ok) {
        remove(item.key);
        count += 1;
        continue;
      }
      if (RETRYABLE.includes(r.error)) {
        mark(item.key, { attempts: item.attempts + 1 });
        break;
      }
      // Rejected by the server: retrying can't help. Keep the entry visible as
      // unsynced rather than silently dropping it.
      mark(item.key, { attempts: item.attempts + 1, failed: true });
    }
    return { synced: count, remaining: read().filter((i) => !i.failed).length };
  };

  const flush = (skipKey?: string) => {
    if (held > 0)
      return Promise.resolve({ synced: 0, remaining: read().length });
    flushing ??= flushOnce(skipKey).finally(() => {
      flushing = null;
    });
    return flushing;
  };

  /** Queued entries are part of the export, and go when the account goes. */
  const withQueue = (account: AccountApi): AccountApi => ({
    exportData: () =>
      holding(async () => {
        const r = await account.exportData();
        if (!r.ok) return r;
        const all = ExportBundle.safeParse({
          ...r.value,
          episodes: [...r.value.episodes, ...read().map((i) => i.episode)].sort(
            (a, b) => a.started_at.localeCompare(b.started_at),
          ),
        });
        return all.success ? ok(all.data) : err("unavailable" as const);
      }),
    deleteAccount: () =>
      holding(async () => {
        const mine = current;
        const r = await account.deleteAccount();
        // Signing out changes who is signed in, so the owner from before is put back.
        current = mine;
        if (r.ok) write([]);
        return r;
      }),
  });

  return {
    mode: inner.mode,
    ...(inner.account ? { account: withQueue(inner.account) } : {}),
    ...(inner.reports ? { reports: inner.reports } : {}),
    // Weather lookups belong to the server copy; queued entries get theirs when they sync.
    retryContext: () => inner.retryContext?.() ?? Promise.resolve(),
    onContextChange: (listener) =>
      inner.onContextChange?.(listener) ?? (() => {}),
    contextSettled: () => inner.contextSettled?.() ?? Promise.resolve(),
    pendingCount: () => read().filter((i) => !i.failed).length,
    flush: () => flush(),
    async createEpisode(input) {
      const key = newKey();
      const me = await refreshOwner();
      // Not signed in: nothing to queue for; the server call reports the error.
      if (me === null)
        return inner.createEpisode(input, { idempotencyKey: key });
      const pending = toPending(key, input);
      if (!pending.ok) return pending;
      if (
        !write([
          ...read(),
          {
            key,
            owner: me,
            queued_at: now().toISOString(),
            attempts: 0,
            failed: false,
            episode: pending.value,
          },
        ])
      ) {
        // Can't queue on this device: fall back to a direct save.
        return inner.createEpisode(input, { idempotencyKey: key });
      }
      if (held > 0) return pending;
      // Earlier entries go first so the server sees them in order.
      await flush(key);
      const r = await inner.createEpisode(input, { idempotencyKey: key });
      if (r.ok || !RETRYABLE.includes(r.error)) {
        // Saved, or rejected for a reason the user must see (e.g. invalid input).
        remove(key);
        return r;
      }
      mark(key, { attempts: 1 });
      return pending;
    },
    async listEpisodes() {
      await refreshOwner();
      const queued = read().map((i) =>
        i.failed ? { ...i.episode, sync_failed: true } : i.episode,
      );
      const r = await inner.listEpisodes();
      if (!r.ok) return queued.length > 0 ? ok(queued.sort(newestFirst)) : r;
      return ok([...r.value, ...queued].sort(newestFirst));
    },
    async getEpisode(id) {
      const key = keyOf(id);
      if (key === null) return inner.getEpisode(id);
      await refreshOwner();
      const item = read().find((i) => i.key === key);
      return item ? ok(item.episode) : err("not_found");
    },
    async updateEpisode(id, input) {
      const key = keyOf(id);
      if (key === null) return inner.updateEpisode(id, input);
      await refreshOwner();
      const items = read();
      const item = items.find((i) => i.key === key);
      if (!item) return err("not_found");
      const pending = toPending(key, input);
      if (!pending.ok) return pending;
      const next = { ...pending.value, created_at: item.episode.created_at };
      if (
        !write(items.map((i) => (i.key === key ? { ...i, episode: next } : i)))
      )
        return err("storage_unavailable");
      return ok(next);
    },
    async deleteEpisode(id) {
      const key = keyOf(id);
      if (key === null) return inner.deleteEpisode(id);
      await refreshOwner();
      if (!read().some((i) => i.key === key)) return err("not_found");
      return remove(key) ? ok(null) : err("storage_unavailable");
    },
  };
}

function defaultKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${String(Date.now())}-${Math.random().toString(36).slice(2)}`;
}

/** Retry delays after failed syncs: 5 s, 15 s, 1 min, then every 5 min. */
export const RETRY_DELAYS_MS = [5_000, 15_000, 60_000, 300_000] as const;

export function nextDelay(failures: number): number {
  return (
    RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)] ?? 300_000
  );
}
