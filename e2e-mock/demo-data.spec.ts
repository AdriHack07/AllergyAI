import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-034 on the demo build: sample entries fill the Timeline.
test("demo: sample entries fill the Timeline", async ({ page }) => {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toHaveText(
    "Added 30 sample entries.",
  );
  await page.goto("/timeline");
  await expect(
    page.locator('[data-testid^="timeline-item-"]:visible').first(),
  ).toBeVisible();
  await expect(byTestId(page, "timeline-empty")).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);
});
