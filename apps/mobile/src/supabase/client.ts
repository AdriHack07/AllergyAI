import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sessionStorage } from "../auth/storage";

let cached: SupabaseClient | null | undefined;

/**
 * One shared client for auth and data. The public URL and anon key are safe in the bundle;
 * RLS protects the data. Returns null when the build has no Supabase settings.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL as string | undefined;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as
    string | undefined;
  cached =
    url && anonKey
      ? createClient(url, anonKey, {
          auth: {
            storage: sessionStorage,
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        })
      : null;
  return cached;
}
