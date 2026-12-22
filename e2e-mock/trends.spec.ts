import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-074 on the demo build: counts, a weekly chart that can be read week by week, details.
test("Analysis: weekly numbers, possible triggers and their details", async ({
  page,
}) => {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();
  await page.goto("/trends");
  await expect(byTestId(page, "week-total")).toHaveText(/^\d+ episodes$/);
  await expect(page.getByText(/^This is not a diagnosis\./)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // Free: no trigger, no pollen, no comparison. The demo purchase opens them.
  await expect(byTestId(page, "premium-locked")).toBeVisible();
  await expect(page.getByText(/birch|pollen|outdoors/i)).toHaveCount(0);
  await byTestId(page, "premium-open").click();
  await byTestId(page, "paywall-buy").click();
  await page.goto("/trends");
  await expect(byTestId(page, "factor-pollen.birch")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // A tap reads one week, the arrow keys move on, a second tap goes back.
  const chart = byTestId(page, "trend-weekly");
  const total = await byTestId(page, "week-total").textContent();
  await chart.click();
  await expect(page.getByText(/^Week of /)).toBeVisible();
  const before = await chart.getAttribute("aria-valuenow");
  await chart.press("ArrowRight");
  await expect(chart).not.toHaveAttribute("aria-valuenow", before ?? "");
  await expectNoSeriousA11yViolations(page);
  await chart.press("Escape");
  await expect(byTestId(page, "week-total")).toHaveText(total ?? "");

  await byTestId(page, "symptom-filter").click();
  await byTestId(page, "trend-symptom-sneezing").click();
  await expect(byTestId(page, "week-total")).not.toHaveText(total ?? "");

  await byTestId(page, "factor-pollen.birch").click();
  await expect(page).toHaveURL(/\/trigger\?/);
  await expect(page.getByText("Only episodes with: Sneezing")).toBeVisible();
  await expect(page.getByText("What speaks against it")).toBeVisible();
  await expect(page.getByText("Hard to separate from")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, "screen-back").click();
  // The filters are still set.
  await expect(byTestId(page, "symptom-filter")).toHaveText("Sneezing");
});
