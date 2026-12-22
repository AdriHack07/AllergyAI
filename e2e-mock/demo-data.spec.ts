import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-034 on the demo build: sample entries fill History.
test("demo: sample entries fill History", async ({ page }) => {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toHaveText(
    "Added 30 sample entries.",
  );
  await page.goto("/timeline");
  await expect(byTestId(page, "timeline-empty")).toHaveCount(0);
  await byTestId(page, "history-title").click();
  await expect(
    page.getByRole("button", { name: /, (A bit|Bad|Awful)$/ }).first(),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});
