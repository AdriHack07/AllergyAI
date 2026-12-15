import { execFileSync } from "node:child_process";

export interface LocalSupabase {
  apiUrl: string;
  anonKey: string;
  mailpitUrl: string;
}

/** Reads URLs and the public anon key of the local stack from env or `supabase status`. */
export function localSupabase(): LocalSupabase {
  const env = process.env;
  if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.MAILPIT_URL) {
    return {
      apiUrl: env.SUPABASE_URL,
      anonKey: env.SUPABASE_ANON_KEY,
      mailpitUrl: env.MAILPIT_URL,
    };
  }
  const status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  ) as Record<string, string | undefined>;
  const apiUrl = status.API_URL;
  const anonKey = status.ANON_KEY;
  const mailpitUrl = status.MAILPIT_URL ?? status.INBUCKET_URL;
  if (!apiUrl || !anonKey || !mailpitUrl) {
    throw new Error("local Supabase is not running (run `supabase start`)");
  }
  return { apiUrl, anonKey, mailpitUrl };
}

interface MailpitList {
  messages: { ID: string; To: { Address: string }[] }[];
}

/** Polls Mailpit for the newest email to `address` and returns the 6-digit code in it. */
export async function otpFromMailpit(
  mailpitUrl: string,
  address: string,
  timeoutMs = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    );
    const list = (await res.json()) as MailpitList;
    const id = list.messages[0]?.ID;
    if (id) {
      const msg = (await (
        await fetch(`${mailpitUrl}/api/v1/message/${id}`)
      ).json()) as { Text: string; HTML: string };
      const code = /\b(\d{6})\b/.exec(`${msg.Text} ${msg.HTML}`)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no OTP email for ${address} within ${String(timeoutMs)} ms`);
}

/** Signs a fresh user in through the real OTP flow and returns their email. */
export async function signInFreshUser(
  supabase: import("@supabase/supabase-js").SupabaseClient,
  mailpitUrl: string,
): Promise<string> {
  // Right after `supabase start` the auth service may still use its default (link-only)
  // template for a few seconds, so a fresh address is tried until an email carries a code.
  for (let attempt = 0; attempt < 6; attempt++) {
    const email = `it-${crypto.randomUUID()}@example.test`;
    const sent = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (sent.error)
      throw new Error(`signInWithOtp failed: ${sent.error.code ?? ""}`);
    const token = await otpFromMailpit(mailpitUrl, email, 5_000).catch(
      () => null,
    );
    if (!token) continue;
    const verified = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });
    if (verified.error)
      throw new Error(`verifyOtp failed: ${verified.error.code ?? ""}`);
    return email;
  }
  throw new Error("no OTP email arrived");
}

/** Service-role key of the LOCAL stack only (tests that act as a server-side service). */
export function localServiceRoleKey(): string {
  const fromEnv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (fromEnv) return fromEnv;
  const status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  ) as Record<string, string | undefined>;
  const key = status.SERVICE_ROLE_KEY;
  if (!key)
    throw new Error("local Supabase is not running (run `supabase start`)");
  return key;
}
