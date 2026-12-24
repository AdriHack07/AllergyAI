// Landing page E2E on the built site: `pnpm --filter web build && pnpm --filter web e2e`.
import { defineConfig, devices } from "@playwright/test";

/** signup.spec.ts reads the port of the second build from here. */
export const SIGNUP_URL = `http://127.0.0.1:${String(Number(process.env.E2E_WEB_PORT ?? "4176") + 1)}`;
const PORT = Number(process.env.E2E_WEB_PORT ?? "4176");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: "off",
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: [
    {
      command: `PORT=${String(PORT)} node ../../../scripts/grind/serve-static.mjs ../dist`,
      url: `http://127.0.0.1:${String(PORT)}/en/`,
      reuseExistingServer: false,
    },
    {
      // A second build with the sign-up form switched on (signup.spec.ts).
      command: `cd .. && pnpm exec astro build --outDir dist/e2e-signup && PORT=${String(PORT + 1)} node ../../scripts/grind/serve-static.mjs dist/e2e-signup`,
      env: {
        ASTRO_TELEMETRY_DISABLED: "1",
        PUBLIC_WAITLIST_URL: "https://list.test/waitlist",
        PUBLIC_PRIVACY_PATH: "/{lang}/privacy/",
      },
      url: `http://127.0.0.1:${String(PORT + 1)}/en/`,
      reuseExistingServer: false,
    },
  ],
});
