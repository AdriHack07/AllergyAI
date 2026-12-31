import { FunctionRegion, type SupabaseClient } from "@supabase/supabase-js";
import { err, ExportBundle, ok } from "core";
import { z } from "zod";
import type { AccountApi, AccountFailure } from "./types";

const Deleted = z.object({ deleted: z.literal(true) });

// Health data stays in the EU (DECISIONS D2).
const region = FunctionRegion.EuCentral1;

/** The HTTP reply behind a failed call; without one the request never arrived. */
const replyOf = (error: unknown): Response | null => {
  const context = (error as { context?: unknown }).context;
  return context instanceof Response ? context : null;
};
const failure = (error: unknown): AccountFailure =>
  replyOf(error) ? "unavailable" : "offline";

/** Calls export-data and delete-account for the signed-in user. */
export function createAccountApi(client: SupabaseClient): AccountApi {
  /** True when an earlier deletion worked but its answer never arrived. */
  const alreadyGone = async (error: unknown): Promise<boolean> => {
    if (replyOf(error)?.status !== 401) return false;
    return (await client.auth.getUser()).error?.code === "user_not_found";
  };
  return {
    async exportData() {
      const response: { data: unknown; error: unknown } =
        await client.functions.invoke("export-data", { region });
      if (response.error) return err(failure(response.error));
      const bundle = ExportBundle.safeParse(response.data);
      return bundle.success ? ok(bundle.data) : err("unavailable" as const);
    },
    async deleteAccount() {
      const response: { data: unknown; error: unknown } =
        await client.functions.invoke("delete-account", {
          body: { confirm: "delete" },
          region,
        });
      if (response.error) {
        if (!(await alreadyGone(response.error)))
          return err(failure(response.error));
      } else if (!Deleted.safeParse(response.data).success)
        return err("unavailable" as const);
      // "local" forgets the session even if the server can no longer be asked.
      await client.auth.signOut({ scope: "local" });
      return ok(null);
    },
  };
}
