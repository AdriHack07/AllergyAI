import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/web/src/**/*.test.ts",
      "scripts/**/*.test.ts",
      "supabase/functions/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/dist/**"],
    coverage: {
      provider: "v8",
      include: [
        "packages/*/src/**/*.ts",
        "apps/web/src/**/*.ts",
        "scripts/**/*.{ts,mjs}",
      ],
      exclude: ["**/*.test.ts", "**/__tests__/**"],
    },
  },
});
