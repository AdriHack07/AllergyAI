import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  localDateTime,
  quickLog,
} from "./helpers.js";

test("C13 empty state opens Log", async ({ page }) => {
  await page.goto("/timeline");
  await expect(byTestId(page, "timeline-empty")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("button", { name: "Log your first episode" }).click();
  await expect(page).toHaveURL(/\/log/);
});

test("C13–C15 timeline grouping, edit and delete survive reloads", async ({
  page,
}) => {
  const yesterday = new Date(Date.now() - 86_400_000);
  yesterday.setHours(9, 15, 0, 0);
  await quickLog(page, "sneezing", 1);
  await quickLog(page, "itchy_eyes", 2);
  await quickLog(page, "cough", 1, localDateTime(yesterday));

  await page.goto("/timeline");
  await expect(page.getByText("Today", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Yesterday")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // Edit severity 1 -> 3.
  await page.getByRole("link", { name: /Sneezing/ }).click();
  await byTestId(page, "episode-edit").click();
  await byTestId(page, "severity-3").click();
  await byTestId(page, "save-episode").click();
  await expect(page.getByText("Severity 3 · Awful")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Severity 3 · Awful")).toBeVisible();
  const detailUrl = page.url();

  // Delete: cancel keeps it, confirm removes it.
  await byTestId(page, "episode-delete").click();
  await byTestId(page, "delete-cancel").click();
  await expect(page.getByText("Sneezing")).toBeVisible();
  await byTestId(page, "episode-delete").click();
  await byTestId(page, "delete-confirm").click();
  await expect(page).toHaveURL(/\/timeline/);
  await page.reload();
  await expect(page.getByText("Itchy eyes")).toBeVisible();
  await expect(page.getByText("Sneezing")).toHaveCount(0);
  await page.goto(detailUrl);
  await expect(byTestId(page, "episode-not-found")).toBeVisible();
});
