import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-029 on the demo build: a report drafted on the device, through the safety engine.
test("Report: create from sample entries, cautious and accessible", async ({
  page,
}) => {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();

  await page.goto("/report");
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

  // Evidence links open the episode.
  await page.locator('[data-testid^="report-episode-"]').first().click();
  await expect(page).toHaveURL(/\/episode\?id=/);
});
