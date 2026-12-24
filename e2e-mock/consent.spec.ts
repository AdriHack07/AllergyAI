import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  skipSetup,
} from "./helpers.js";

// AAI-013 on the demo build: a fresh browser has no consent, so Log is closed until
// the health-data box is ticked; withdrawing it in Settings closes Log again.
test.use({ storageState: { cookies: [], origins: [] } });

test("consent first, then Log; withdraw closes Log", async ({ page }) => {
  await page.goto("/log");
  await expect(
    page.getByRole("heading", { name: "Your consent" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  await byTestId(page, "consent-health_data").click();
  await byTestId(page, "consent-continue").click();
  await expect(
    page.getByRole("heading", { name: "Where's home?" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await skipSetup(page);
  await expect(
    page.getByRole("heading", { name: "How are you feeling?" }),
  ).toBeVisible();

  await page.goto("/settings");
  await byTestId(page, "open-privacy").click();
  await expect(page.getByText("AI reports: no consent")).toBeVisible();
  await byTestId(page, "consent-toggle-health_data").click();
  await expect(
    page.getByRole("heading", { name: "Your consent" }),
  ).toBeVisible();
});

test("setup: home and reminder are kept and shown in Profile", async ({
  page,
}) => {
  await page.goto("/log");
  await byTestId(page, "consent-health_data").click();
  await byTestId(page, "consent-continue").click();
  await byTestId(page, "place-search").fill("Vienna");
  await page
    .locator('[data-testid^="place-"][role="radio"]:visible')
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "When should we ask?" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, `setup-time-${String(21 * 60)}`).click();
  await byTestId(page, "setup-remind").click();
  await expect(byTestId(page, "face-0")).toBeVisible();

  await page.goto("/settings");
  await expect(byTestId(page, "open-home")).toContainText("Vienna");
  await expect(byTestId(page, "open-reminder")).toContainText(/9\sPM/);
  await byTestId(page, "open-reminder").click();
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, "reminder-off").click();
  await page.goto("/settings");
  await expect(byTestId(page, "open-reminder")).toContainText("Off");
});
