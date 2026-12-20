import type { Result } from "core";

/** What the app needs to know about the signed-in user. No email is logged anywhere. */
export interface AuthSession {
  readonly userId: string;
  readonly email: string | null;
}

export type AuthError =
  | "invalid_email"
  | "invalid_code"
  | "rate_limited"
  | "network"
  | "not_configured"
  | "unknown";

/** Email one-time-code sign-in (AAI-012). Implemented by Supabase Auth and by the demo mock. */
export interface AuthClient {
  readonly mode: "mock" | "supabase";
  /** Synchronous session, when the client knows it without I/O (the demo mock). */
  peekSession?(): AuthSession | null;
  getSession(): Promise<AuthSession | null>;
  /** Subscribes to session changes; returns an unsubscribe function. */
  onChange(listener: (session: AuthSession | null) => void): () => void;
  sendCode(email: string): Promise<Result<null, AuthError>>;
  verifyCode(
    email: string,
    code: string,
  ): Promise<Result<AuthSession, AuthError>>;
  signOut(): Promise<void>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (value: string): boolean => EMAIL.test(value.trim());
export const isCode = (value: string): boolean => /^\d{6}$/.test(value.trim());
