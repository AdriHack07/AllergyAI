/**
 * AAI-033 account deletion. Removing the auth user cascades to every user-owned table and
 * clears inference_audit.user_id. Storage objects don't cascade, so the user's photos
 * (AAI-021) are removed first; if that fails, the account stays and the request can be repeated.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok, type Result } from "core";
import { removeFolder } from "providers";
import { z } from "zod";
import { bearerToken, json } from "../_shared/http";

export async function deleteAccount(
  admin: SupabaseClient,
  userId: string,
): Promise<Result<null, "storage_unavailable">> {
  const photos = await removeFolder(
    admin.storage.from("episode-photos"),
    userId,
  );
  if (!photos.ok) return err("storage_unavailable");
  const { error } = await admin.auth.admin.deleteUser(userId);
  // Already gone counts as done, so a repeated request is harmless.
  if (error && error.status !== 404) return err("storage_unavailable");
  return ok(null);
}

const Body = z.object({ confirm: z.literal("delete") });

/** POST {"confirm":"delete"} deletes the account the bearer token belongs to. */
export function createDeleteHandler(
  admin: SupabaseClient,
  authenticate: (token: string) => Promise<string | null>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "POST")
      return json(405, { error: "method_not_allowed" });
    const token = bearerToken(request);
    const userId = token ? await authenticate(token) : null;
    if (!userId) return json(401, { error: "unauthorized" });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: "bad_request" });
    }
    if (!Body.safeParse(body).success)
      return json(400, { error: "bad_request" });
    const result = await deleteAccount(admin, userId);
    return result.ok
      ? json(200, { deleted: true })
      : json(500, { error: result.error });
  };
}
