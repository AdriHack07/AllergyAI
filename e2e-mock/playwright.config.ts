// Offline E2E against the mock-backend web build (DECISIONS D13). Run with `pnpm e2e:mock`.
// Not the CI `e2e/` suite: that one runs against local Supabase once AAI-004 exists.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_MOCK_PORT ?? "4175");
const BASE_URL = `http://127.0.0.1:${String(PORT)}`;

// Specs build dates in Node and type them into the browser (`localDateTime`), so both
// must be in the same zone. Otherwise "yesterday" is another day for some hours a night.
const TIMEZONE = "Europe/Vienna";
process.env.TZ = TIMEZONE;

/**
 * The demo user has already given health and AI consent (AAI-013), so specs can open
 * any screen directly. consent.spec.ts starts from an empty browser instead.
 * Key and shape: apps/mobile/src/consent/mock.ts (DEMO_CONSENT_KEY, ConsentRecord).
 */
export const CONSENTED_STATE = {
  cookies: [],
  origins: [
    {
      origin: BASE_URL,
      localStorage: [
        {
          name: "allergyai.demo.v1.consents",
          value: JSON.stringify(
            ["health_data", "ai_processing"].map((consent_type) => ({
              consent_type,
              version: "v1",
              granted_at: "2026-01-01T00:00:00.000Z",
              withdrawn_at: null,
            })),
          ),
        },
      ],
    },
  ],
};

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    // Popups close at once, so a step never meets one that is still sliding out.
    contextOptions: { reducedMotion: "reduce" },
    storageState: CONSENTED_STATE,
    trace: "off",
    timezoneId: TIMEZONE,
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
