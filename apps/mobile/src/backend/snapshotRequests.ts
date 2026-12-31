/**
 * Asks the context-snapshot function (AAI-023) to look up an entry's weather after it was
 * saved. Nothing waits for it; a call that didn't get through is repeated at the next
 * catch-up, like the lookups the on-phone version makes itself.
 */

/** What became of one call: a new snapshot, nothing to do, or worth another try. */
export type SnapshotOutcome = "stored" | "unchanged" | "failed";

/** Entries asked for again per catch-up. */
const MAX_RETRIES = 20;

export class SnapshotRequests {
  private readonly running = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly call: (episodeId: string) => Promise<SnapshotOutcome>,
  ) {}

  /** Runs `listener` when a snapshot was stored. Returns the way to stop. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Calls for one entry run one after the other, so an edit is never left out. */
  request(id: string): Promise<void> {
    const next = (this.running.get(id) ?? Promise.resolve())
      .then(() => this.call(id))
      .catch((): SnapshotOutcome => "failed")
      .then((outcome) => {
        if (outcome === "failed") this.failed.add(id);
        else this.failed.delete(id);
        if (outcome === "stored")
          for (const listener of this.listeners) listener();
      })
      .finally(() => {
        if (this.running.get(id) === next) this.running.delete(id);
      });
    this.running.set(id, next);
    return next;
  }

  /** Failed calls first, then the entries still waiting (newest first), one at a time. */
  async catchUp(waiting: readonly string[]): Promise<void> {
    const ids = [...new Set([...this.failed, ...waiting])];
    for (const id of ids.slice(0, MAX_RETRIES)) await this.request(id);
  }

  /** Resolves once no call is running. */
  async settled(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running.values());
  }
}
