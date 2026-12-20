import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { seedDemo } from "../../scripts/seed/demo";
import { localServiceRoleKey, localSupabase } from "./local";

// AAI-034: pnpm seed:demo against local Supabase is idempotent.
describe("seed:demo (local)", () => {
  it(
    "creates 30 demo episodes with context once; a re-run adds nothing",
    { timeout: 90_000 },
    async () => {
      const admin = createClient(
        localSupabase().apiUrl,
        localServiceRoleKey(),
        {
          auth: { persistSession: false, autoRefreshToken: false },
        },
      );
      const first = await seedDemo(admin);
      expect(first.total).toBe(30);
      const again = await seedDemo(admin);
      expect(again).toEqual({ userId: first.userId, added: 0, total: 30 });
      const snapshots = await admin
        .from("context_snapshots")
        .select("episode_id", { count: "exact", head: true })
        .eq("user_id", first.userId);
      expect(snapshots.count).toBe(30);
    },
  );
});
