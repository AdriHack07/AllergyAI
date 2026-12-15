/**
 * AAI-034 `pnpm seed:demo`: creates (or reuses) the local demo user demo@allergyai.test and
 * ~30 episodes with context snapshots. Idempotent: episodes are keyed by
 * client_idempotency_key, so a second run adds nothing. Local stack only (see guard.ts).
 */
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { demoEpisodes } from "core";
import { checkSeedTarget } from "./guard.js";

export const DEMO_EMAIL = "demo@allergyai.test";

function localStatus(): { url: string; serviceKey: string } {
  const env = process.env;
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)
    return { url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY };
  const status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  ) as Record<string, string | undefined>;
  if (!status.API_URL || !status.SERVICE_ROLE_KEY)
    throw new Error("local Supabase is not running (run `supabase start`)");
  return { url: status.API_URL, serviceKey: status.SERVICE_ROLE_KEY };
}

async function demoUserId(admin: SupabaseClient): Promise<string> {
  const list = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (list.error) throw new Error(`listUsers: ${list.error.message}`);
  const found = list.data.users.find((u) => u.email === DEMO_EMAIL);
  if (found) return found.id;
  const created = await admin.auth.admin.createUser({
    email: DEMO_EMAIL,
    email_confirm: true,
  });
  if (created.error) throw new Error(`createUser: ${created.error.message}`);
  return created.data.user.id;
}

/** Seeds and returns how many episodes were added (0 on a re-run). */
export async function seedDemo(
  admin: SupabaseClient,
  end: Date = new Date(),
): Promise<{ userId: string; added: number; total: number }> {
  const userId = await demoUserId(admin);
  let added = 0;
  for (const e of demoEpisodes(end)) {
    const inserted = await admin
      .from("episodes")
      .upsert(
        {
          user_id: userId,
          client_idempotency_key: e.demo_key,
          started_at: e.started_at,
          timezone: e.timezone,
          severity: e.severity,
          duration_minutes: e.duration_minutes,
          onset_to_peak_minutes: e.onset_to_peak_minutes,
          location_lat: e.location?.lat ?? null,
          location_lon: e.location?.lon ?? null,
          location_source: e.location?.source ?? null,
          notes: e.notes,
          red_flag: false,
        },
        {
          onConflict: "user_id,client_idempotency_key",
          ignoreDuplicates: true,
        },
      )
      .select("id");
    if (inserted.error) throw new Error(`episodes: ${inserted.error.message}`);
    const id = (inserted.data as { id: string }[])[0]?.id;
    if (!id) continue; // already seeded
    added += 1;
    const children = await Promise.all([
      admin
        .from("episode_symptoms")
        .insert(
          e.symptoms.map((symptom_code) => ({ episode_id: id, symptom_code })),
        ),
      e.exposures.length > 0
        ? admin.from("episode_exposures").insert(
            e.exposures.map((x) => ({
              episode_id: id,
              category: x.category,
              item: x.item,
              free_text: null,
            })),
          )
        : Promise.resolve({ error: null }),
      admin.from("context_snapshots").insert({
        episode_id: id,
        user_id: userId,
        status: "ok",
        variables: e.context,
        source: "demo",
        attribution: e.context?.status === "ok" ? e.context.attribution : null,
        fetched_at: e.started_at,
        provider_version: "demo-1",
        request_hash: `demo:${e.demo_key}`,
      }),
    ]);
    const failed = children.find((r) => r.error);
    if (failed?.error) throw new Error(`children: ${failed.error.message}`);
  }
  const count = await admin
    .from("episodes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  return { userId, added, total: count.count ?? 0 };
}

async function main(): Promise<void> {
  const { url, serviceKey } = localStatus();
  const guard = checkSeedTarget({
    url,
    projectRef: process.env.SUPABASE_PROJECT_REF,
    productionRef: process.env.PRODUCTION_PROJECT_REF,
  });
  if (!guard.ok) {
    process.stderr.write(`seed:demo refused: ${guard.reason}\n`);
    process.exit(1);
  }
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const r = await seedDemo(admin);
  process.stdout.write(
    `seed:demo ok: ${String(r.added)} added, ${String(r.total)} demo episodes for ${DEMO_EMAIL} (sign in locally via Mailpit)\n`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === new URL(`file://${process.argv[1]}`).href
) {
  void main();
}
