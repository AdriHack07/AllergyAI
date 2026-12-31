/** What main.ts serves. Whose account it is comes from the verified token, never the body. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Authenticate } from "../_shared/auth";
import { guarded } from "../_shared/http";
import { createDeleteHandler } from "./service";

export interface DeleteEndpointDeps {
  /** Service role. */
  readonly admin: SupabaseClient;
  readonly authenticate: Authenticate;
  /** Receives codes only. */
  readonly log: (event: Record<string, string>) => void;
}

// No consent check: deleting is a legal right that outlives consent.
export const createDeleteEndpoint = ({
  admin,
  authenticate,
  log,
}: DeleteEndpointDeps) =>
  guarded(
    "delete-account",
    createDeleteHandler(
      admin,
      async (token) => (await authenticate(token))?.userId ?? null,
    ),
    log,
  );
