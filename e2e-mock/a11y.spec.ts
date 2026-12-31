import { expect, test, type Page } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  expectSaved,
  pickSymptom,
  withPremium,
} from "./helpers.js";
import { layoutProblems } from "./layout.js";

/**
 * AAI-035 accessibility pass on the demo build. Every route of the app gets an axe
 * scan, and Log, the report and the paywall are checked with 200% text for cut-off text
 * and controls out of reach. Routes are listed here on purpose: a new screen needs a line.
 */

async function addSamples(page: Page): Promise<void> {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();
}

test("axe: zero serious/critical violations on every route (signed in)", async ({
  page,
}) => {
  await addSamples(page);
  const routes = [
    "/log",
    "/timeline",
    "/trends",
    "/report",
    "/trigger?id=pollen.birch",
    "/settings",
    "/profile/language",
    "/profile/units",
    "/profile/home",
    "/profile/privacy",
    "/profile/data",
    "/about-analysis",
    "/example",
    "/first-days",
    "/onboarding",
    "/paywall",
    "/usage",
  ];
  for (const route of routes) {
    await test.step(route, async () => {
      await page.goto(route);
      await expectNoSeriousA11yViolations(page);
    });
  }
  await withPremium(page);
  for (const route of ["/trends", "/timeline", "/trigger?id=pollen.birch"])
    await test.step(`${route} with Premium`, async () => {
      await page.goto(route);
      await expectNoSeriousA11yViolations(page);
    });
  await test.step("/report with a report", async () => {
    await page.goto("/report");
    await byTestId(page, "report-create").click();
    await expect(byTestId(page, "report-status")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });
});

test("axe: zero serious/critical violations on every route (signed out)", async ({
  page,
}) => {
  await page.goto("/settings");
  await byTestId(page, "sign-out").click();
  for (const route of ["/", "/sign-in", "/about-analysis"]) {
    await test.step(route, async () => {
      await page.goto(route);
      await expectNoSeriousA11yViolations(page);
    });
  }
});

/*
 * 200% text (AAI-035), as 200% browser zoom: every CSS pixel doubles, so the layout
 * viewport halves (412 x 839 to 206 x 420). The web build has no system text size,
 * and zoom gives the same text-to-width ratio as text at 200% on the full screen.
 * It is not the same as Dynamic Type: zoom also scales icons and fixed boxes, the
 * height halves too, and native font-size caps (`maxFontSizeMultiplier`) do nothing
 * on web. Dynamic Type on a real iPhone is still untested.
 *
 * The check measures element boxes (see layout.ts), so it needs no baseline images.
 * `SCREENSHOTS=<dir>` also saves what was checked, for review.
 */
const FULL = { width: 412, height: 839 };
const HALF = { width: 206, height: 420 };

async function check(page: Page, name: string): Promise<void> {
  // Sheets slide up with a spring; measure where they come to rest.
  await page.waitForTimeout(800);
  const dir = process.env.SCREENSHOTS;
  if (dir)
    await page.screenshot({
      path: `${dir}/aai-035-200-${test.info().title.slice(0, 2)}-${name}.png`,
    });
  expect.soft(await layoutProblems(page), name).toEqual([]);
}

async function closeSheet(page: Page): Promise<void> {
  // The sheet on top is the last one.
  await byTestId(page, "sheet-close").last().click();
}

for (const [language, locale] of [
  ["en", "en-GB"],
  ["de", "de-DE"],
] as const) {
  test.describe(`200% text, ${language}`, () => {
    test.use({ locale, viewport: FULL });

    test(`${language}: Log, report and paywall hold up`, async ({ page }) => {
      test.setTimeout(90_000);
      await withPremium(page);
      await addSamples(page);
      await page.setViewportSize(HALF);

      await page.goto("/log");
      await check(page, "today");
      await byTestId(page, "face-2").click();
      await check(page, "popup");
      await pickSymptom(page, "sneezing");
      await expectSaved(page);
      await check(page, "popup-saved");
      for (const part of ["location", "time", "note"]) {
        await byTestId(page, `add-${part}`).click();
        await check(page, `popup-${part}`);
        await closeSheet(page);
      }
      await closeSheet(page);
      await expect(byTestId(page, "ongoing")).toBeVisible();
      await check(page, "today-ongoing");

      await page.goto("/report");
      await byTestId(page, "report-create").click();
      await expect(byTestId(page, "report-status")).toBeVisible();
      await check(page, "report");

      await page.evaluate(() => {
        localStorage.removeItem("allergyai.demo.v1.premium");
      });
      await page.goto("/paywall");
      await expect(byTestId(page, "paywall-buy")).toBeVisible();
      await check(page, "paywall");

      // A red flag: the message comes first, and the popup can still be closed.
      await page.goto("/log");
      await byTestId(page, "face-2").click();
      await byTestId(page, "symptom-other").click();
      await check(page, "popup-other");
      await byTestId(page, "symptom-throat_swelling").click();
      await expect(byTestId(page, "emergency-banner")).toBeInViewport();
      await check(page, "popup-emergency");
      await byTestId(page, "emergency-call").scrollIntoViewIfNeeded();
      await expect(byTestId(page, "emergency-call")).toBeInViewport();
      await check(page, "popup-emergency-call");
      await closeSheet(page);
      await expect(byTestId(page, "sheet-close")).toHaveCount(0);
    });
  });
}

// Regression (AAI-054): the static export prerendered titles at width 0 (17 px).
test("a screen opened directly shows its large title at full size", async ({
  page,
}) => {
  await page.goto("/about-analysis");
  await expect(
    page.getByRole("heading", { name: "About this analysis" }),
  ).toHaveCSS("font-size", "34px");
});
