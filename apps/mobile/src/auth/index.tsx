import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createAuth } from "./create";
import type { AuthClient, AuthSession } from "./types";

export * from "./types";
export { createMockAuth, DEMO_SESSION } from "./mock";

export { createAuth } from "./create";

export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; session: AuthSession };

interface AuthContextValue {
  client: AuthClient;
  state: AuthState;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const toState = (session: AuthSession | null): AuthState =>
  session ? { status: "signedIn", session } : { status: "signedOut" };

export function AuthProvider({
  client,
  children,
}: {
  client?: AuthClient;
  children: ReactNode;
}) {
  const auth = useMemo(() => client ?? createAuth(), [client]);
  const [state, setState] = useState<AuthState>(() =>
    auth.peekSession ? toState(auth.peekSession()) : { status: "loading" },
  );
  useEffect(() => {
    let active = true;
    void auth.getSession().then((session) => {
      if (active) setState(toState(session));
    });
    const unsubscribe = auth.onChange((session) => {
      if (active) setState(toState(session));
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [auth]);
  const value = useMemo(() => ({ client: auth, state }), [auth, state]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth outside AuthProvider");
  return value;
}
