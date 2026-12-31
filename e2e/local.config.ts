// End-to-end against the on-phone release build (EXPO_PUBLIC_BACKEND=local, AAI-090).
// `pnpm e2e:local`; also the first half of `pnpm e2e`. No Supabase, and no network:
// local.spec.ts answers for our weather function. Own build folder and port.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_LOCAL_PORT ?? "4177");
const BASE_URL = `http://127.0.0.1:${String(PORT)}`;

// The specs run in Node and the browser; both must be in the same zone.
const TIMEZONE = "Europe/Vienna";
process.env.TZ = TIMEZONE;
// Stands in for the weather function; local.spec.ts answers it.
const WEATHER_URL = "https://weather.example.test/weather";
process.env.E2E_WEATHER_URL = WEATHER_URL;

export default defineConfig({
  testDir: ".",
  testMatch: "local.spec.ts",
  outputDir: "../test-results",
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  globalTimeout: 6 * 60_000,
  expect: { timeout: 15_000 },
  // CI uploads playwright-report/; the Supabase run only starts if this one passed.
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
    serviceWorkers: "block",
    timezoneId: TIMEZONE,
    locale: "en-GB",
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    // --clear: Metro's cache may hold a bundle built with other EXPO_PUBLIC_* values.
    command: `pnpm --filter mobile exec expo export --platform web --output-dir dist-local --clear && PORT=${String(PORT)} node scripts/grind/serve-static.mjs apps/mobile/dist-local`,
    url: `${BASE_URL}/log`,
    env: {
      EXPO_NO_TELEMETRY: "1",
      EXPO_PUBLIC_BACKEND: "local",
      EXPO_PUBLIC_PROVIDERS: "",
      EXPO_PUBLIC_WEATHER_URL: WEATHER_URL,
    },
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    cwd: "..",
  },
});
