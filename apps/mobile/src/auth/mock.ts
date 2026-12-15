import { err, ok } from "core";
import { isCode, isEmail, type AuthClient, type AuthSession } from "./types";

export const DEMO_SESSION: AuthSession = { userId: "demo-user", email: null };

/**
 * Demo auth for the offline preview and tests. Starts signed in by default so the demo opens
 * straight into the app; any six-digit code signs in.
 */
export function createMockAuth(
  options: { signedIn?: boolean } = {},
): AuthClient {
  let session: AuthSession | null =
    options.signedIn === false ? null : DEMO_SESSION;
  const listeners = new Set<(s: AuthSession | null) => void>();
  const emit = () => {
    for (const listener of listeners) listener(session);
  };
  return {
    mode: "mock",
    peekSession: () => session,
    getSession: () => Promise.resolve(session),
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sendCode: (email) =>
      Promise.resolve(
        isEmail(email) ? ok(null) : err("invalid_email" as const),
      ),
    verifyCode(email, code) {
      if (!isEmail(email))
        return Promise.resolve(err("invalid_email" as const));
      if (!isCode(code)) return Promise.resolve(err("invalid_code" as const));
      session = { userId: DEMO_SESSION.userId, email: email.trim() };
      emit();
      return Promise.resolve(ok(session));
    },
    signOut() {
      session = null;
      emit();
      return Promise.resolve();
    },
  };
}
