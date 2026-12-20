/**
 * AAI-034 safety guard for `pnpm seed:demo`: demo data may only go to a local stack.
 * Refuses when SUPABASE_PROJECT_REF is the production ref, and when the URL isn't local.
 */
export type GuardResult = { ok: true } | { ok: false; reason: string };

export function checkSeedTarget(env: {
  url: string;
  projectRef?: string;
  productionRef?: string;
}): GuardResult {
  if (
    env.projectRef &&
    env.productionRef &&
    env.projectRef.trim() === env.productionRef.trim()
  ) {
    return {
      ok: false,
      reason: "SUPABASE_PROJECT_REF is the production project",
    };
  }
  let host: string;
  try {
    host = new URL(env.url).hostname;
  } catch {
    return { ok: false, reason: "SUPABASE_URL is not a valid URL" };
  }
  if (
    ![
      "127.0.0.1",
      "localhost",
      "::1",
      "[::1]",
      "host.docker.internal",
    ].includes(host)
  ) {
    return { ok: false, reason: `refusing non-local target ${host}` };
  }
  return { ok: true };
}
