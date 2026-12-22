import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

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
