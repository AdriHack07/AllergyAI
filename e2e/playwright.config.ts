// End-to-end against the Supabase web build and the local stack (AAI-037). `pnpm e2e`,
// after `supabase start`. It builds the app itself, because the public URL and anon key
// of the stack are compiled into the bundle. The demo-build suite is e2e-mock/.
import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "../supabase/integration/local.js";

const PORT = Number(process.env.E2E_PORT ?? "4176");
const BASE_URL = `http://127.0.0.1:${String(PORT)}`;

// The specs run in Node and the browser; both must be in the same zone.
const TIMEZONE = "Europe/Vienna";
process.env.TZ = TIMEZONE;

const supabase = localSupabase();
// Workers inherit these, so `supabase status` runs only once.
process.env.SUPABASE_URL = supabase.apiUrl;
process.env.SUPABASE_ANON_KEY = supabase.anonKey;
process.env.MAILPIT_URL = supabase.mailpitUrl;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  testIgnore: "local.spec.ts", // the on-phone build: local.config.ts
  outputDir: "../test-results",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  globalTimeout: 8 * 60_000,
  expect: { timeout: 15_000 },
  // CI uploads playwright-report/ when the job fails.
  reporter: [
    ["list", { printSteps: true }],
    ["html", { outputFolder: "../playwright-report", open: "never" }],
  ],
  use: {
    baseURL: BASE_URL,
    // Popups close at once, so a step never meets one that is still sliding out.
    contextOptions: { reducedMotion: "reduce" },
    actionTimeout: 15_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    timezoneId: TIMEZONE,
    locale: "en-GB",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: [
    {
      // The edge functions, which `supabase start` leaves off (config.toml), with fixture
      // weather. Without a token the function answers 401, which means it is up.
      command:
        "pnpm functions:build && supabase functions serve --env-file e2e/functions.env",
      url: `${supabase.apiUrl}/functions/v1/context-snapshot`,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
      timeout: 180_000,
      stdout: "pipe",
      cwd: "..",
    },
    {
      // --clear: Metro's cache may hold a bundle built with other EXPO_PUBLIC_* values.
      command: `pnpm --filter mobile build:web --clear && PORT=${String(PORT)} pnpm grind:start`,
      url: `${BASE_URL}/log`,
      env: {
        EXPO_PUBLIC_BACKEND: "supabase",
        EXPO_PUBLIC_SUPABASE_URL: supabase.apiUrl,
        EXPO_PUBLIC_SUPABASE_ANON_KEY: supabase.anonKey,
        // No store on the web: the demo one, so the paid report can be tested.
        EXPO_PUBLIC_PREMIUM: "demo",
      },
      reuseExistingServer: false,
      timeout: 300_000,
      stdout: "pipe",
      cwd: "..",
    },
  ],
});
