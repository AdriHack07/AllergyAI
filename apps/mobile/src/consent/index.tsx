import { activeConsents, CONSENT_TYPES, type ConsentType } from "core";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth";
import type { BackendMode } from "../backend/types";
import { createConsentStore } from "./create";
import type { ConsentStore } from "./types";

export type { ConsentStore } from "./types";

/** The on-phone release sends nothing to an AI provider and has no photos (D28). */
export const consentTypes = (mode: BackendMode): readonly ConsentType[] =>
  mode === "local" ? ["health_data"] : CONSENT_TYPES;

export type ConsentState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; active: ReadonlySet<ConsentType> };

interface ConsentValue {
  state: ConsentState;
  grant: (types: readonly ConsentType[]) => Promise<boolean>;
  withdraw: (type: ConsentType) => Promise<boolean>;
}

const ConsentContext = createContext<ConsentValue | null>(null);

export function ConsentProvider({
  store,
  children,
}: {
  store?: ConsentStore;
  children: ReactNode;
}) {
  const consentStore = useMemo(() => store ?? createConsentStore(), [store]);
  const { state: auth } = useAuth();
  const userId = auth.status === "signedIn" ? auth.session.userId : null;
  const [state, setState] = useState<ConsentState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const r = await consentStore.list();
    setState(
      r.ok
        ? { status: "ready", active: activeConsents(r.value) }
        : { status: "error" },
    );
    return r.ok;
  }, [consentStore]);

  useEffect(() => {
    if (userId === null) {
      setState({ status: "loading" });
      return;
    }
    void refresh();
  }, [userId, refresh]);

  const grant = useCallback(
    async (types: readonly ConsentType[]) =>
      (await consentStore.grant(types)).ok && (await refresh()),
    [consentStore, refresh],
  );
  const withdraw = useCallback(
    async (type: ConsentType) =>
      (await consentStore.withdraw(type)).ok && (await refresh()),
    [consentStore, refresh],
  );

  const value = useMemo(
    () => ({ state, grant, withdraw }),
    [state, grant, withdraw],
  );
  return (
    <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
  );
}

export function useConsent(): ConsentValue {
  const value = useContext(ConsentContext);
  if (!value) throw new Error("useConsent outside ConsentProvider");
  return value;
}
