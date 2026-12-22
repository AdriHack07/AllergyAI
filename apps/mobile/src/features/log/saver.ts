import type {
  Backend,
  BackendError,
  EpisodeInput,
  StoredEpisode,
} from "../../backend";

export type SaveState =
  | { kind: "empty" }
  | { kind: "saving" }
  | { kind: "saved"; episode: StoredEpisode }
  | { kind: "failed"; error: BackendError };

function newKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return (
    c?.randomUUID?.() ??
    `log-${String(Date.now())}-${String(Math.random()).slice(2)}`
  );
}

/**
 * Saves one episode while the person is still tapping (FLOW-V2.md §4). Writes run one
 * at a time and only the newest state is kept waiting, so quick taps end in one episode.
 */
export class EpisodeSaver {
  private id: string | null;
  private key = newKey();
  private waiting: { input: EpisodeInput | null } | null = null;
  private failed: { input: EpisodeInput | null } | null = null;
  private running: Promise<void> | null = null;
  private state: SaveState;

  constructor(
    private readonly backend: Backend,
    private readonly onState: (state: SaveState) => void,
    existing: StoredEpisode | null = null,
  ) {
    this.id = existing?.id ?? null;
    this.state = existing
      ? { kind: "saved", episode: existing }
      : { kind: "empty" };
  }

  /** The newest state of the entry; null takes it back. */
  set(input: EpisodeInput | null): void {
    this.waiting = { input };
    this.failed = null;
    this.running ??= this.run();
  }

  /** Tries the write that failed last again. */
  retry(): void {
    if (this.failed) this.set(this.failed.input);
  }

  /** Resolves with the final state once nothing is waiting. */
  async settled(): Promise<SaveState> {
    while (this.running) await this.running;
    return this.state;
  }

  private hasWaiting(): boolean {
    return this.waiting !== null;
  }

  private report(state: SaveState): void {
    this.state = state;
    this.onState(state);
  }

  private async run(): Promise<void> {
    while (this.waiting) {
      const { input } = this.waiting;
      this.waiting = null;
      this.report({ kind: "saving" });
      const error = await this.write(input);
      if (error === null) continue;
      // A newer change replaces the failed one, so only the last failure counts.
      if (this.hasWaiting()) continue;
      this.failed = { input };
      this.report({ kind: "failed", error });
    }
    this.running = null;
  }

  private async write(
    input: EpisodeInput | null,
  ): Promise<BackendError | null> {
    if (input === null) {
      if (this.id !== null) {
        const r = await this.backend.deleteEpisode(this.id);
        if (!r.ok && r.error !== "not_found") return r.error;
      }
      this.id = null;
      // A later tap is a new entry, not a retry of the removed one.
      this.key = newKey();
      if (!this.hasWaiting()) this.report({ kind: "empty" });
      return null;
    }
    const r =
      this.id === null
        ? await this.backend.createEpisode(input, { idempotencyKey: this.key })
        : await this.backend.updateEpisode(this.id, input);
    if (!r.ok) return r.error;
    this.id = r.value.id;
    if (!this.hasWaiting()) this.report({ kind: "saved", episode: r.value });
    return null;
  }
}
