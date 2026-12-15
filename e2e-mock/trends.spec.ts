import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  quickLog,
} from "./helpers.js";

// AAI-031 on the demo build: charts with text alternatives, no serious axe violations.
test("Trends shows weekly counts and conditions with text alternatives", async ({
  page,
}) => {
  await quickLog(page, "sneezing", 2);
  await page.goto("/trends");
  await expect(
    page.getByRole("heading", { name: "Episodes per week" }),
  ).toBeVisible();
  await expect(
    page.getByText(/^All symptoms: 1 episode in the last 8 weeks\./),
  ).toBeVisible();
  await byTestId(page, "trend-variable-humidity").click();
  await expect(
    page.getByText(/^Humidity on the day of each episode|^No Humidity data/),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});
