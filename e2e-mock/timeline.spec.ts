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

test("C13–C15 days, edit and delete survive reloads", async ({ page }) => {
  // Calendar days, not multiples of 24 h: those slip a day across a clock change.
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(9, 15, 0, 0);
  const dayKey = localDateTime(yesterday).slice(0, 10);
  await quickLog(page, "sneezing", 1);
  await quickLog(page, "itchy_eyes", 2);
  await quickLog(page, "cough", 1, localDateTime(yesterday));

  await page.goto("/timeline");
  await expect(byTestId(page, "history-day")).toHaveText("Today");
  await expect(page.getByText("Sneezing")).toBeVisible();
  await expect(page.getByText("Cough")).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // The month view leads to yesterday, also across a month boundary.
  await byTestId(page, "history-title").click();
  await expect(byTestId(page, "history-month")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  if ((await byTestId(page, `day-${dayKey}`).count()) === 0)
    await byTestId(page, "history-previous").click();
  await byTestId(page, `day-${dayKey}`).click();
  await expect(byTestId(page, "history-day")).toHaveText("Yesterday");
  await expect(page.getByText("Cough")).toBeVisible();
  await expect(page.getByText("A bit, 09:15")).toBeVisible();

  // Edit "A bit" -> "Awful" in the logging popup.
  await page.goto("/timeline");
  const options = page.getByRole("button", { name: "Options for Sneezing" });
  await options.click();
  await byTestId(page, "episode-edit").click();
  await byTestId(page, "face-3").click();
  await byTestId(page, "sheet-close").click();
  await expect(page.getByText(/^Awful, \d/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Awful, \d/)).toBeVisible();

  // Delete: cancel keeps it, confirm removes it.
  await options.click();
  await byTestId(page, "episode-delete").click();
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, "delete-cancel").click();
  await expect(page.getByText("Sneezing")).toBeVisible();
  await options.click();
  await byTestId(page, "episode-delete").click();
  await byTestId(page, "delete-confirm").click();
  await expect(page.getByText("Sneezing")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Itchy eyes")).toBeVisible();
  await expect(page.getByText("Sneezing")).toHaveCount(0);
});

test("swiping turns the week", async ({ page }) => {
  const lastWeek = new Date();
  lastWeek.setDate(lastWeek.getDate() - 7);
  await quickLog(page, "cough", 1, localDateTime(lastWeek));
  await page.goto("/timeline");
  await expect(page.getByText("Nothing logged")).toBeVisible();
  const box = await byTestId(page, "history-week").boundingBox();
  if (!box) throw new Error("no week strip");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 60, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText("Cough")).toBeVisible();
});
