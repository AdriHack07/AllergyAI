import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { createMockProvider } from "providers";
import { browserStore, createMockBackend } from "./mock";
import { createOutboxBackend, nextDelay, type OutboxBackend } from "./outbox";
import { getSupabaseClient } from "../supabase/client";
import { createSupabaseBackend } from "./supabase";
import type { Backend } from "./types";

export * from "./types";

/** EXPO_PUBLIC_BACKEND=mock selects the demo backend; anything else is Supabase. */
export function createBackend(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): Backend {
  if (mode !== "mock") {
    // Episodes are queued on the device first and synced (AAI-020), per signed-in user.
    const client = getSupabaseClient();
    return createOutboxBackend(createSupabaseBackend(client), browserStore(), {
      owner: async () =>
        client
          ? ((await client.auth.getSession()).data.session?.user.id ?? null)
          : null,
    });
  }
  const providers = process.env.EXPO_PUBLIC_PROVIDERS as string | undefined;
  return createMockBackend(
    undefined,
    undefined,
    providers === "mock" ? createMockProvider({ latencyMs: 300 }) : null,
  );
}

const BackendContext = createContext<Backend | null>(null);

export function BackendProvider({
  backend,
  children,
}: {
  backend?: Backend;
  children: ReactNode;
}) {
  const value = useMemo(() => backend ?? createBackend(), [backend]);
  useOutboxSync(value);
  return (
    <BackendContext.Provider value={value}>{children}</BackendContext.Provider>
  );
}

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error("useBackend outside BackendProvider");
  return backend;
}

function isOutbox(b: Backend): b is OutboxBackend {
  return "flush" in b && "pendingCount" in b;
}

/** Retries queued episodes with backoff, and right away when the device comes online. */
function useOutboxSync(backend: Backend) {
  useEffect(() => {
    if (!isOutbox(backend)) return;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const life = { stopped: false };
    const stopped = () => life.stopped;
    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void run(), ms);
    };
    const run = async () => {
      if (stopped()) return;
      const { remaining } = await backend.flush();
      failures = remaining > 0 ? failures + 1 : 0;
      if (!stopped())
        schedule(remaining > 0 ? nextDelay(failures) : IDLE_CHECK_MS);
    };
    const online = () => {
      failures = 0;
      void run();
    };
    const target = globalThis as {
      addEventListener?: (type: string, fn: () => void) => void;
      removeEventListener?: (type: string, fn: () => void) => void;
    };
    target.addEventListener?.("online", online);
    void run();
    return () => {
      life.stopped = true;
      if (timer) clearTimeout(timer);
      target.removeEventListener?.("online", online);
    };
  }, [backend]);
}

/** While nothing is queued, look again every 30 s (cheap: reads device storage only). */
const IDLE_CHECK_MS = 30_000;
