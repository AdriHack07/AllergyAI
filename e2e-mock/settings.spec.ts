import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-014 on the demo build: language and units persist across reloads.
test("language and units are saved and survive a reload", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await byTestId(page, "open-units").click();
  await byTestId(page, "units-imperial").click();
  await byTestId(page, "screen-back").click();
  await byTestId(page, "open-language").click();
  await byTestId(page, "locale-de").click();
  await expect(page.getByRole("heading", { name: "Sprache" })).toBeVisible();
  await byTestId(page, "screen-back").click();
  await expect(byTestId(page, "open-units")).toContainText("Imperial");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Profil" })).toBeVisible();
  await byTestId(page, "open-units").click();
  await expect(byTestId(page, "units-imperial")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});
