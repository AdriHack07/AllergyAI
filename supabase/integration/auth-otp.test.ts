import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { localSupabase, otpFromMailpit } from "./local.js";

// AAI-012: email OTP sign-in against local Supabase, reading the code from Mailpit.
describe("email OTP sign-in (local Supabase)", () => {
  it(
    "sends a code, verifies it and reads the session",
    { timeout: 60_000 },
    async () => {
      const { apiUrl, anonKey, mailpitUrl } = localSupabase();
      const supabase = createClient(apiUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // Right after `supabase start` the auth service may still use its default (link-only)
      // template for a few seconds, so a fresh address is tried until an email carries a code.
      let email = "";
      let token: string | null = null;
      for (let attempt = 0; attempt < 6 && !token; attempt++) {
        email = `otp-${randomUUID()}@example.test`;
        const sent = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: true },
        });
        expect(sent.error).toBeNull();
        token = await otpFromMailpit(mailpitUrl, email, 5_000).catch(
          () => null,
        );
      }
      if (!token) throw new Error("no OTP email arrived");
      const verified = await supabase.auth.verifyOtp({
        email,
        token,
        type: "email",
      });
      expect(verified.error).toBeNull();

      const { data } = await supabase.auth.getSession();
      expect(data.session?.user.email).toBe(email);
      expect(data.session?.access_token).toBeTruthy();

      const wrong = await supabase.auth.verifyOtp({
        email,
        token: "000000",
        type: "email",
      });
      expect(wrong.error).not.toBeNull();

      await supabase.auth.signOut();
      expect((await supabase.auth.getSession()).data.session).toBeNull();
    },
  );
});
