import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { createDemoPremiumStore } from "./demo";
import { createNativePremiumStore } from "./native";
import type { PremiumStore } from "./types";

export * from "./types";

/** EXPO_PUBLIC_BACKEND=mock buys nothing; every other build asks the platform's store. */
export function createPremiumStore(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): PremiumStore {
  return mode === "mock"
    ? createDemoPremiumStore()
    : createNativePremiumStore();
}

export type PremiumStatus = "loading" | "locked" | "unlocked";

interface PremiumValue {
  status: PremiumStatus;
  /** Single reports that are paid for but not created yet. */
  reportCredits: number;
  store: PremiumStore;
  /** Asks the store again, e.g. after a purchase. */
  refresh: () => Promise<void>;
}

const PremiumContext = createContext<PremiumValue | null>(null);

export function PremiumProvider({
  store,
  children,
}: {
  store?: PremiumStore;
  children: ReactNode;
}) {
  const used = useMemo(() => store ?? createPremiumStore(), [store]);
  const [status, setStatus] = useState<PremiumStatus>("loading");
  const [reportCredits, setReportCredits] = useState(0);

  const refresh = useCallback(async () => {
    const [active, credits] = await Promise.all([
      used.isActive(),
      used.reportCredits(),
    ]);
    if (credits.ok) setReportCredits(credits.value);
    setStatus((before) =>
      active.ok
        ? active.value
          ? "unlocked"
          : "locked"
        : // The store didn't answer: keep what was known instead of locking a payer out.
          before === "loading"
          ? "locked"
          : before,
    );
  }, [used]);

  useEffect(() => {
    void refresh();
    const stop = used.onChange(() => void refresh());
    // Cancelled, renewed or refunded while the app was in the background.
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      stop();
      foreground.remove();
    };
  }, [used, refresh]);

  const value = useMemo(
    () => ({ status, reportCredits, store: used, refresh }),
    [status, reportCredits, used, refresh],
  );
  return (
    <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>
  );
}

export function usePremium(): PremiumValue {
  const value = useContext(PremiumContext);
  if (!value) throw new Error("usePremium outside PremiumProvider");
  return value;
}
