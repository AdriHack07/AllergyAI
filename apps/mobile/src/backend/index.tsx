import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createMockBackend } from "./mock";
import { createSupabaseBackend } from "./supabase";
import type { Backend } from "./types";

export * from "./types";

/** EXPO_PUBLIC_BACKEND=mock selects the demo backend; anything else is Supabase. */
export function createBackend(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): Backend {
  return mode === "mock" ? createMockBackend() : createSupabaseBackend();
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
  return (
    <BackendContext.Provider value={value}>{children}</BackendContext.Provider>
  );
}

export function useBackend(): Backend {
  const backend = useContext(BackendContext);
  if (!backend) throw new Error("useBackend outside BackendProvider");
  return backend;
}
