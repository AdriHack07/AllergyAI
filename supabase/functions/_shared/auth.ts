/** Who is calling a function, for the functions that act for a signed-in user. */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { err, ok, type Result } from "core";

export interface Caller {
  readonly userId: string;
  /** Acts as that user: Row Level Security applies to every query. */
  readonly client: SupabaseClient;
}

/** Null when the token isn't a signed-in user's (also the public anon key). */
export type Authenticate = (token: string) => Promise<Caller | null>;

export const createAuthenticate =
  (url: string, anonKey: string): Authenticate =>
  async (token) => {
    const client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      // Capitalised like supabase-js writes it: otherwise the header is sent twice.
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data, error } = await client.auth.getUser(token);
    return error ? null : { userId: data.user.id, client };
  };

/** Active (not withdrawn) health-data consent (AAI-013). */
export async function hasHealthConsent(
  user: SupabaseClient,
): Promise<Result<boolean, "storage_unavailable">> {
  const response: { data: unknown; error: unknown } = await user.rpc(
    "has_consent",
    { target: "health_data" },
  );
  const { data, error } = response;
  return error ? err("storage_unavailable") : ok(data === true);
}
