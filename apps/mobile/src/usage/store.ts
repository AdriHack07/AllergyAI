import {
  EMPTY_USAGE,
  USAGE_CONSENT_VERSION,
  UsageState,
  chooseUsage,
  recordUsage,
  seeExperiment,
  takeBatch,
  type UsageBatch,
  type UsageEventName,
  type UsageProps,
} from "core";
import { browserStore, type KeyValueStore } from "../backend/mock";

/** Starts with the app prefix, so "Delete everything" removes it (AAI-033). */
export const USAGE_KEY = "allergyai.usage.v1";

/**
 * - `on`: counts are sent to our collector.
 * - `demo`: counts stay in this browser and are never sent.
 * - `off`: no address was built in, so nothing is counted and the question isn't shown.
 */
export type UsageMode = "on" | "demo" | "off";

export interface UsageOptions {
  mode: UsageMode;
  url?: string;
  storage?: KeyValueStore;
  now?: () => Date;
  random?: () => number;
  send?: (url: string, batch: UsageBatch) => Promise<number>;
  meta: () => Pick<UsageBatch, "app_version" | "locale" | "platform">;
}

const post = async (url: string, batch: UsageBatch): Promise<number> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(batch),
  });
  return response.status;
};

/** Only stops double counting; it protects nothing, so Math.random is enough. */
function batchId(random: () => number): string {
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(random() * 16).toString(16));
  const variant = "89ab"[Math.floor(random() * 4)] ?? "8";
  return `${hex(8).join("")}-${hex(4).join("")}-4${hex(3).join("")}-${variant}${hex(3).join("")}-${hex(12).join("")}`;
}

function parse(raw: string | null): UsageState {
  if (raw === null) return EMPTY_USAGE;
  try {
    const value = JSON.parse(raw) as unknown;
    const whole = UsageState.safeParse(value);
    // After an update a stored count may no longer be on the list: drop counts, keep the answer.
    const answer = whole.success
      ? whole
      : UsageState.safeParse({
          ...(value as object),
          counts: [],
          pending: null,
        });
    return answer.success && answer.data.choiceVersion === USAGE_CONSENT_VERSION
      ? answer.data
      : EMPTY_USAGE;
  } catch {
    return EMPTY_USAGE;
  }
}

/** Reads storage every time, so a wipe can't be undone by a copy in memory. */
export function createUsage({
  mode,
  url,
  storage = browserStore(),
  now = () => new Date(),
  random = Math.random,
  send = post,
  meta,
}: UsageOptions) {
  const listeners = new Set<() => void>();
  let sending = false;

  const read = (): UsageState => {
    try {
      return parse(storage.getItem(USAGE_KEY));
    } catch {
      return EMPTY_USAGE;
    }
  };
  const write = (state: UsageState) => {
    try {
      storage.setItem(USAGE_KEY, JSON.stringify(state));
    } catch {
      // Counting must never get in the way of the app.
    }
  };

  return {
    mode,
    choice: (): UsageState["choice"] => read().choice,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    choose(yes: boolean) {
      if (mode === "off" || read().choice === (yes ? "yes" : "no")) return;
      write(chooseUsage(yes, now()));
      listeners.forEach((l) => {
        l();
      });
    },
    track<N extends UsageEventName>(name: N, props: UsageProps<N>) {
      if (mode === "off") return;
      const before = read();
      const after = recordUsage(before, name, props, now());
      if (after !== before) write(after);
    },
    variant(id: string): string {
      const before = mode === "off" ? EMPTY_USAGE : read();
      const seen = seeExperiment(before, id, now(), random);
      if (seen.state !== before) write(seen.state);
      return seen.variant;
    },
    /** Sends what is waiting. A failed batch stays and goes out again unchanged. */
    async flush(): Promise<void> {
      if (mode !== "on" || !url || sending) return;
      const before = read();
      const state = takeBatch(before, { batch_id: batchId(random), ...meta() });
      const batch = state.pending;
      if (state.choice !== "yes" || !batch) return;
      if (state !== before) write(state);
      sending = true;
      try {
        const status = await send(url, batch);
        const refused = status === 400 || status === 413;
        if (!refused && (status < 200 || status > 299)) return;
        const latest = read();
        if (latest.pending?.batch_id === batch.batch_id)
          write({ ...latest, pending: null });
      } catch {
        // Offline: next time.
      } finally {
        sending = false;
      }
    },
  };
}
export type Usage = ReturnType<typeof createUsage>;
