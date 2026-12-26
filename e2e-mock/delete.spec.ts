import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  skipSetup,
  withPremium,
} from "./helpers.js";

// AAI-033 on the demo build: Settings → Delete everything removes all app data in this browser.
test("Settings: delete everything, with confirmation", async ({ page }) => {
  await withPremium(page);
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();
  await page.goto("/report");
  await byTestId(page, "report-create").click();
  await expect(byTestId(page, "report-status")).toBeVisible();

  await page.goto("/settings");
  await byTestId(page, "open-data").click();
  await byTestId(page, "wipe").click();
  await expect(byTestId(page, "wipe-yes")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  // Cancel keeps everything.
  await byTestId(page, "wipe-cancel").click();
  await expect(byTestId(page, "wipe-yes")).toHaveCount(0);

  await byTestId(page, "wipe").click();
  await byTestId(page, "wipe-yes").click();
  await expect(byTestId(page, "wipe-done")).toHaveText(
    "Everything was deleted from this device.",
  );
  const left = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith("allergyai.")),
  );
  expect(left).toEqual([]);

  // Consent was deleted too, so health screens stay closed until it is given again.
  await page.goto("/timeline");
  await expect(byTestId(page, "consent-health_data")).toBeVisible();
  await expect(byTestId(page, "timeline-empty")).toHaveCount(0);
  await expect(byTestId(page, "wipe-done")).toHaveCount(0);
  await byTestId(page, "consent-health_data").click();
  await byTestId(page, "consent-ai_processing").click();
  await byTestId(page, "consent-continue").click();
  await skipSetup(page);
  await expect(byTestId(page, "face-0")).toBeVisible();

  await page.goto("/timeline");
  await expect(byTestId(page, "timeline-empty")).toBeVisible();
  await withPremium(page); // The demo purchase was wiped too.
  await page.goto("/report");
  await expect(byTestId(page, "state-noEpisodes")).toBeVisible();
});
