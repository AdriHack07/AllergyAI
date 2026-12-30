/** HTTP layer for context-snapshot: auth, consent, ownership, limits and status codes. */
import type { Result } from "core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { hasHealthConsent, type Authenticate } from "../_shared/auth";
import { bearerToken, json, withCors } from "../_shared/http";
import type { TakeQuota } from "../_shared/quota";
import type { snapshotEpisode, SnapshotError } from "./service";

/** Catching up asks for at most 20 entries at a time. */
export const MAX_PER_USER_PER_HOUR = 120;

const Body = z.strictObject({ episode_id: z.uuid() });

export interface SnapshotDeps {
  readonly authenticate: Authenticate;
  readonly takeQuota: TakeQuota;
  /** `snapshotEpisode` with the service role, so only ever called for the caller's own. */
  readonly snapshot: (episodeId: string) => ReturnType<typeof snapshotEpisode>;
  readonly now?: () => number;
  /** Receives codes only. */
  readonly log?: (event: Record<string, string>) => void;
}

/** True or false, or null if the database can't say. Row Level Security hides others'. */
async function owns(
  user: SupabaseClient,
  episodeId: string,
): Promise<boolean | null> {
  const { data, error } = await user
    .from("episodes")
    .select("id")
    .eq("id", episodeId)
    .maybeSingle();
  return error ? null : data !== null;
}

export function createContextSnapshotHandler(
  deps: SnapshotDeps,
): (request: Request) => Promise<Response> {
  const now = deps.now ?? Date.now;
  const fail = (status: number, error: string) => {
    if (status >= 500) deps.log?.({ function: "context-snapshot", error });
    return json(status, { error });
  };
  const answer = (result: Result<object, SnapshotError>) =>
    result.ok
      ? json(200, result.value)
      : fail(result.error === "not_found" ? 404 : 500, result.error);

  const handle = async (request: Request): Promise<Response> => {
    const token = bearerToken(request);
    const caller = token ? await deps.authenticate(token) : null;
    if (!caller) return fail(401, "unauthorized");
    if (request.method !== "POST") return fail(405, "method_not_allowed");
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail(400, "bad_request");
    const { episode_id } = body.data;

    const consent = await hasHealthConsent(caller.client);
    if (!consent.ok) return fail(500, consent.error);
    if (!consent.value) return fail(403, "consent_required");
    const own = await owns(caller.client, episode_id);
    if (own === null) return fail(500, "storage_unavailable");
    if (!own) return fail(404, "not_found");
    const hour = new Date(now()).toISOString().slice(0, 13);
    const allowed = await deps.takeQuota(
      `s:${caller.userId}:${hour}`,
      MAX_PER_USER_PER_HOUR,
      3600,
    );
    if (!allowed) return fail(429, "rate_limited");
    return answer(await deps.snapshot(episode_id));
  };

  return withCors(async (request) => {
    try {
      return await handle(request);
    } catch {
      return fail(500, "internal");
    }
  });
}
