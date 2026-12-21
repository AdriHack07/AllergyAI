import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-014 on the demo build: language and units persist across reloads.
test("language and units are saved and survive a reload", async ({ page }) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "You & your data" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await byTestId(page, "units-imperial").click();
  await byTestId(page, "locale-de").click();
  await expect(
    page.getByRole("heading", { name: "Du & deine Daten" }),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Du & deine Daten" }),
  ).toBeVisible();
  await expect(byTestId(page, "units-imperial")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});
