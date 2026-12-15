import { defineConfig } from "vitest/config";

/** Integration tests against a running local Supabase (`supabase start`). */
export default defineConfig({
  test: {
    include: ["supabase/integration/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
