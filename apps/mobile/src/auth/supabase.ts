import {
  createClient,
  type AuthError as SupabaseAuthError,
  type Session,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { err, ok } from "core";
import { sessionStorage } from "./storage";
import {
  isCode,
  isEmail,
  type AuthClient,
  type AuthError,
  type AuthSession,
} from "./types";

const toSession = (s: Session | null): AuthSession | null =>
  s ? { userId: s.user.id, email: s.user.email ?? null } : null;

export function mapAuthError(error: SupabaseAuthError): AuthError {
  if (error.status === 429) return "rate_limited";
  if (error.code === "otp_expired" || error.code === "invalid_credentials")
    return "invalid_code";
  if (error.code === "email_address_invalid") return "invalid_email";
  if (error.name === "AuthRetryableFetchError") return "network";
  return "unknown";
}

/** The public URL and anon key are safe in the bundle; RLS protects the data. */
export function createSupabaseClientFromEnv(): SupabaseClient | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL as string | undefined;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as
    string | undefined;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: {
      storage: sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
}

export function createSupabaseAuth(client: SupabaseClient | null): AuthClient {
  if (!client) {
    const notConfigured = () => Promise.resolve(err("not_configured" as const));
    return {
      mode: "supabase",
      getSession: () => Promise.resolve(null),
      onChange: () => () => undefined,
      sendCode: notConfigured,
      verifyCode: notConfigured,
      signOut: () => Promise.resolve(),
    };
  }
  return {
    mode: "supabase",
    async getSession() {
      const { data } = await client.auth.getSession();
      return toSession(data.session);
    },
    onChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        listener(toSession(session));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    },
    async sendCode(email) {
      if (!isEmail(email)) return err("invalid_email" as const);
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true },
      });
      return error ? err(mapAuthError(error)) : ok(null);
    },
    async verifyCode(email, code) {
      if (!isEmail(email)) return err("invalid_email" as const);
      if (!isCode(code)) return err("invalid_code" as const);
      const { data, error } = await client.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      const session = toSession(data.session);
      if (error) return err(mapAuthError(error));
      return session ? ok(session) : err("unknown" as const);
    },
    async signOut() {
      await client.auth.signOut();
    },
  };
}
