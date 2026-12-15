// Offline E2E against the mock-backend web build (DECISIONS D13). Run with `pnpm e2e:mock`.
// Not the CI `e2e/` suite: that one runs against local Supabase once AAI-004 exists.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_MOCK_PORT ?? "4175");

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: "off",
    timezoneId: "Europe/Vienna",
    locale: "en-GB",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `pnpm grind:build && PORT=${String(PORT)} pnpm grind:start`,
    url: `http://127.0.0.1:${String(PORT)}/log`,
    reuseExistingServer: false,
    timeout: 300_000,
    cwd: "..",
  },
});
