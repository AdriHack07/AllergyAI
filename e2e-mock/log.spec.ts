import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  expectSaved,
  localDateTime,
  openLog,
} from "./helpers.js";

test("demo mode marker is visible", async ({ page }) => {
  await page.goto("/log");
  await expect(byTestId(page, "demo-banner")).toBeVisible();
});

test("C07 quick log: a face and a symptom, saved", async ({ page }) => {
  await page.goto("/log");
  await byTestId(page, "face-1").click();
  await byTestId(page, "symptom-sneezing").click();
  await expectSaved(page);
  await page.goto("/timeline");
  await expect(page.getByText("Today", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Sneezing")).toBeVisible();
  await expect(page.getByText("Severity 1 · A bit")).toBeVisible();
});

test("C09 validation: nothing is saved without a symptom; a future start shows an error", async ({
  page,
}) => {
  await page.goto("/log");
  await byTestId(page, "face-1").click();
  await byTestId(page, "sheet-close").click();
  await page.goto("/timeline");
  await expect(byTestId(page, "timeline-empty")).toBeVisible();

  await openLog(page, "sneezing", 1);
  await byTestId(page, "add-time").click();
  await byTestId(page, "custom-start").fill(
    localDateTime(new Date(Date.now() + 2 * 3600_000)),
  );
  await byTestId(page, "part-done").click();
  await expect(
    page.getByText("The start time can't be in the future."),
  ).toBeVisible();
});

test("C10 red flag: banner first with tel:112, indicator in Timeline", async ({
  page,
}) => {
  await openLog(page, "throat_swelling", 2);
  const banner = byTestId(page, "emergency-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("call 112");
  await expect(byTestId(page, "emergency-call")).toHaveAttribute(
    "href",
    "tel:112",
  );
  await expectNoSeriousA11yViolations(page);
  await page.goto("/timeline");
  await expect(page.getByText("⚠ Emergency message shown")).toBeVisible();
});

test("C12 no false alarm for mild notes", async ({ page }) => {
  await openLog(page, "sneezing", 1);
  await byTestId(page, "add-note").click();
  await byTestId(page, "notes").fill("Mild, fine after an hour");
  await byTestId(page, "part-done").click();
  await expectSaved(page);
  await expect(byTestId(page, "emergency-banner")).toHaveCount(0);
});

test("Today fits a small phone without scrolling; the popup has no serious axe violations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/log");
  await expect(byTestId(page, "face-0")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  const scrolls = await page.evaluate(() =>
    Math.max(
      0,
      ...Array.from(document.querySelectorAll("*"))
        .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY))
        .map((el) => el.scrollHeight - el.clientHeight),
    ),
  );
  expect(scrolls).toBeLessThanOrEqual(1);
  await byTestId(page, "face-2").click();
  await expect(byTestId(page, "sheet-close")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});

test("the popup closes with Escape, a tap outside and a drag down", async ({
  page,
}) => {
  await page.goto("/log");
  const close = byTestId(page, "sheet-close");
  const open = async () => {
    await byTestId(page, "face-2").click();
    await expect(close).toBeVisible();
  };
  await open();
  await page.keyboard.press("Escape");
  await expect(close).toHaveCount(0);

  await open();
  await page.mouse.click(20, 20);
  await expect(close).toHaveCount(0);

  await open();
  await page.waitForTimeout(500); // let the sheet settle
  const box = await byTestId(page, "sheet-grab").boundingBox();
  if (!box) throw new Error("no grab area");
  const x = box.x + box.width / 2;
  const y = box.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 100, { steps: 5 });
  await page.mouse.move(x, y + 260, { steps: 5 });
  await page.mouse.up();
  await expect(close).toHaveCount(0);
});
