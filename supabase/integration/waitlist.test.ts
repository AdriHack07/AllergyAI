import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createSupabaseWaitlistRepo } from "../functions/waitlist/repo";
import { createWaitlistHandler } from "../functions/waitlist/service";
import { localServiceRoleKey, localSupabase } from "./local";

// AAI-041: submit, read the email in Mailpit, confirm through its link, unsubscribe.
describe("waitlist on local Supabase", () => {
  it(
    "confirms through the emailed link and deletes on unsubscribe",
    { timeout: 30_000 },
    async () => {
      const { apiUrl, mailpitUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const handler = createWaitlistHandler({
        repo: createSupabaseWaitlistRepo(admin),
        send: async (email) =>
          (
            await fetch(`${mailpitUrl}/api/v1/send`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                From: { Email: "hello@example.test" },
                To: [{ Email: email.to }],
                Subject: email.subject,
                Text: email.text,
              }),
            })
          ).ok,
        config: {
          name: "Demo",
          siteUrl: "https://demo.example",
          legalNotice: "Impressum",
          secret: "integration-test",
        },
      });
      const post = async (body: unknown) =>
        (
          await handler(
            new Request("https://fn.example", {
              method: "POST",
              body: JSON.stringify(body),
            }),
          )
        ).status;
      const email = `wl-${crypto.randomUUID()}@example.test`;
      const confirmedAt = async () =>
        (
          await admin
            .from("waitlist")
            .select("confirmed_at")
            .eq("email", email)
            .overrideTypes<
              { confirmed_at: string | null }[],
              { merge: false }
            >()
        ).data?.map((r) => r.confirmed_at);

      expect(
        await post({ action: "signup", email, locale: "de", consent: true }),
      ).toBe(202);
      expect(await confirmedAt()).toEqual([null]);

      const search = (await (
        await fetch(
          `${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
        )
      ).json()) as { messages: { ID: string }[] };
      const { Text } = (await (
        await fetch(
          `${mailpitUrl}/api/v1/message/${search.messages[0]?.ID ?? ""}`,
        )
      ).json()) as { Text: string };
      const token = (page: string) =>
        new RegExp(`/de/${page}/#([0-9a-f.-]+)`).exec(Text)?.[1];

      expect(await post({ action: "confirm", token: token("confirm") })).toBe(
        200,
      );
      expect(await confirmedAt()).toEqual([expect.any(String)]);
      expect(
        await post({ action: "unsubscribe", token: token("unsubscribe") }),
      ).toBe(200);
      expect(await confirmedAt()).toEqual([]);
    },
  );
});
