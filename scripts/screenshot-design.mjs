// AAI-054 visual QA: one screenshot per route, light and dark (EN), into
// docs/screenshots/design-v1/, each screen also scanned with axe (exit 1 on a
// serious or critical violation). Needs a running preview:
//   pnpm grind:build && PORT=4173 pnpm grind:start
//   node scripts/screenshot-design.mjs
// PLAYWRIGHT_CHROMIUM overrides the browser binary.
/* global document, getComputedStyle */
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { chromium, devices } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const OUT = "docs/screenshots/design-v1";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM,
});

let failures = 0;

for (const colorScheme of ["light", "dark"]) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    deviceScaleFactor: 1,
    baseURL: BASE,
    colorScheme,
    locale: "en-GB",
    timezoneId: "Europe/Vienna",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const id = (testId) =>
    page.locator(`[data-testid="${testId}"]:visible`).first();
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    // The app scrolls inside its own view: grow the window to the content height.
    const extra = await page.evaluate(() =>
      Math.max(
        0,
        ...Array.from(document.querySelectorAll("*"))
          .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY))
          .map((el) => el.scrollHeight - el.clientHeight),
      ),
    );
    const size = page.viewportSize();
    await page.setViewportSize({ ...size, height: size.height + extra });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${name}-${colorScheme}.png` });
    await page.setViewportSize(size);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const bad = violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    failures += bad.length;
    console.log(
      `axe ${name} ${colorScheme}: ${bad.map((v) => v.id).join(", ") || "ok"}`,
    );
  };
  const visit = async (route, name) => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await shot(name);
  };

  // A fresh browser is signed in to the demo, without consent.
  await page.goto("/log");
  await id("consent-continue").waitFor();
  await shot("consent");
  await id("consent-health_data").click();
  await id("consent-ai_processing").click();
  await id("consent-continue").click();
  await id("save-episode").waitFor();

  await page.goto("/settings");
  await id("add-samples").click();
  await id("samples-result").waitFor();
  await visit("/settings", "settings");
  await visit("/log", "log");
  await visit("/timeline", "timeline");
  const item = await page
    .locator('[data-testid^="timeline-item-"]:visible')
    .first()
    .getAttribute("data-testid");
  const episode = item.replace("timeline-item-", "");
  await visit(`/episode?id=${episode}`, "episode");
  await visit(`/edit?id=${episode}`, "edit");
  await visit("/episode?id=does-not-exist", "not-found");
  await visit("/trends", "trends");
  await visit("/report", "report-intro");
  await id("report-create").click();
  await id("report-status").waitFor();
  await shot("report");
  await visit("/about-analysis", "about-analysis");

  await page.goto("/settings");
  await id("sign-out").click();
  // No reload from here: the demo session lives in memory.
  await page.getByRole("button", { name: "Continue" }).waitFor();
  await shot("onboarding");
  // Signed out, the sign-in screen is reached from the welcome screen.
  await page.getByRole("button", { name: "Continue" }).click();
  await id("auth-send").waitFor();
  await shot("sign-in");
  await context.close();
}
await browser.close();
if (failures > 0) process.exitCode = 1;
