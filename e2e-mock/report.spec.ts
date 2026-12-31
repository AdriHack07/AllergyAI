import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  withPremium,
} from "./helpers.js";

// AAI-029 on the demo build: a report drafted on the device, through the safety engine.
test("Report: create from sample entries, cautious and accessible", async ({
  page,
}) => {
  await withPremium(page);
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();

  await page.goto("/trends");
  await byTestId(page, "open-report").click();
  await expect(page).toHaveURL(/\/report/);
  await expect(byTestId(page, "tab-bar")).toHaveCount(0);
  await byTestId(page, "screen-back").click();
  await expect(page).toHaveURL(/\/trends/);
  await byTestId(page, "open-report").click();
  await byTestId(page, "report-create").click();
  await expect(
    page.getByRole("heading", { name: "Possible patterns to look into" }),
  ).toBeVisible();
  await expect(page.getByText(/Possible trigger: Birch pollen/)).toBeVisible();
  await expect(
    page.getByText(/Confidence: (low|moderate)/).first(),
  ).toBeVisible();
  await expect(byTestId(page, "report-footer")).toContainText(
    "This is not a diagnosis",
  );
  await expect(byTestId(page, "report-generate-again")).toBeDisabled();
  await expectNoSeriousA11yViolations(page);

  // Evidence links open History on the day of the episode.
  await page.locator('[data-testid^="report-episode-"]').first().click();
  await expect(page).toHaveURL(/\/timeline\?episode=/);
  await expect(
    page.locator('[data-testid^="timeline-item-"]:visible').first(),
  ).toBeVisible();
});

// AAI-036: every report links to "About this analysis".
test("Report links to About this analysis", async ({ page }) => {
  await withPremium(page);
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();
  await page.goto("/report");
  await byTestId(page, "report-create").click();
  await byTestId(page, "report-about").click();
  await expect(page).toHaveURL(/\/about-analysis/);
  await expect(
    page.getByRole("heading", { name: "Together is not the same as related" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, "screen-back").click();
  await expect(byTestId(page, "report-status")).toBeVisible();
});
