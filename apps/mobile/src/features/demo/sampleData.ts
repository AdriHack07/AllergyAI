import { demoCheckIns, demoEpisodes } from "core";
import type { Backend } from "../../backend";
import { checkInStore } from "../../checkins/store";

/**
 * AAI-034 for the demo build: adds the ~30 sample episodes (birch-season shape, sample
 * context) and a dozen fine days, so History and Analysis have something to show. Skips ones already present.
 * Returns how many were added, or null when not in the demo build or storage failed.
 */
export async function addSampleEntries(
  backend: Backend,
  now: Date = new Date(),
): Promise<number | null> {
  if (backend.mode !== "mock") return null;
  const existing = await backend.listEpisodes();
  if (!existing.ok) return null;
  const have = new Set(existing.value.map((e) => e.started_at));
  let added = 0;
  for (const sample of demoEpisodes(now)) {
    if (have.has(sample.started_at)) continue;
    const { demo_key, ...episode } = sample;
    const r = await backend.createEpisode(
      { ...episode, red_flag_rules: [] },
      { keepContext: true, idempotencyKey: demo_key },
    );
    if (r.ok) added += 1;
  }
  const checkIns = checkInStore();
  const known = await checkIns.list();
  const fineAt = new Set(known.ok ? known.value.map((c) => c.checked_at) : []);
  for (const { context, ...fine } of demoCheckIns(now))
    if (!fineAt.has(fine.checked_at)) await checkIns.create(fine, context);
  return added;
}
