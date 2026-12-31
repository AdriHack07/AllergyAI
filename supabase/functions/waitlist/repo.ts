/** WaitlistRepo on Supabase. Needs the service-role client: the table is closed to everyone else. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok } from "core";
import { z } from "zod";
import type { WaitlistRepo } from "./service";

const COLUMNS = "id, email, locale, confirmation_sent_at, confirmed_at";
const Row = z
  .object({
    id: z.string(),
    email: z.string(),
    locale: z.enum(["en", "de"]),
    confirmation_sent_at: z.string().nullable(),
    confirmed_at: z.string().nullable(),
  })
  .transform((r) => ({
    id: r.id,
    email: r.email,
    locale: r.locale,
    confirmationSentAt: r.confirmation_sent_at,
    confirmedAt: r.confirmed_at,
  }));
const unavailable = err("storage_unavailable" as const);

export function createSupabaseWaitlistRepo(
  admin: SupabaseClient,
): WaitlistRepo {
  const table = () => admin.from("waitlist");
  return {
    async countSentSince(since) {
      const { count, error } = await table()
        .select("id", { count: "exact", head: true })
        .gte("confirmation_sent_at", since.toISOString());
      return error || count === null ? unavailable : ok(count);
    },
    async deleteUnconfirmedBefore(before) {
      const { error } = await table()
        .delete()
        .is("confirmed_at", null)
        .lt("created_at", before.toISOString());
      return error ? unavailable : ok(null);
    },
    async findOrCreate(email, locale, consentTextVersion) {
      const { error } = await table().upsert(
        { email, locale, consent_text_version: consentTextVersion },
        { onConflict: "email", ignoreDuplicates: true },
      );
      if (error) return unavailable;
      const row = Row.safeParse(
        (await table().select(COLUMNS).eq("email", email).maybeSingle()).data,
      );
      return row.success ? ok(row.data) : unavailable;
    },
    async markSent(id, at) {
      const { error } = await table()
        .update({ confirmation_sent_at: at.toISOString() })
        .eq("id", id);
      return error ? unavailable : ok(null);
    },
    async confirm(id, at) {
      const updated = await table()
        .update({ confirmed_at: at.toISOString() })
        .eq("id", id)
        .is("confirmed_at", null)
        .select(COLUMNS)
        .maybeSingle();
      if (updated.error) return unavailable;
      const found = updated.data
        ? updated
        : await table().select(COLUMNS).eq("id", id).maybeSingle();
      if (found.error) return unavailable;
      if (!found.data) return ok(null);
      const row = Row.safeParse(found.data);
      return row.success
        ? ok({ entry: row.data, first: updated.data !== null })
        : unavailable;
    },
    async remove(id) {
      const { error } = await table().delete().eq("id", id);
      return error ? unavailable : ok(null);
    },
  };
}
