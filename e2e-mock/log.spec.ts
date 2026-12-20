import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  localDateTime,
} from "./helpers.js";

test("demo mode marker is visible", async ({ page }) => {
  await page.goto("/log");
  await expect(byTestId(page, "demo-banner")).toBeVisible();
});

test("C07 quick log: saved in at most 5 interactions after opening Log", async ({
  page,
}) => {
  await page.goto("/log");
  let interactions = 0;
  const tap = async (id: string) => {
    interactions += 1;
    await byTestId(page, id).click();
  };
  await tap("symptom-sneezing");
  await tap("severity-1");
  await tap("save-episode");
  await expect(byTestId(page, "save-success")).toBeVisible();
  expect(interactions).toBeLessThanOrEqual(5);
  await page.goto("/timeline");
  await expect(page.getByText("Today")).toBeVisible();
  await expect(page.getByText("Sneezing")).toBeVisible();
  await expect(page.getByText("Severity 1 · Mild")).toBeVisible();
});

test("C09 validation: future start and missing symptom show errors and save nothing", async ({
  page,
}) => {
  await page.goto("/log");
  await byTestId(page, "save-episode").click();
  await expect(page.getByText("Choose at least one symptom.")).toBeVisible();
  await byTestId(page, "symptom-sneezing").click();
  await byTestId(page, "severity-1").click();
  await byTestId(page, "onset-earlier").click();
  await byTestId(page, "custom-start").fill(
    localDateTime(new Date(Date.now() + 2 * 3600_000)),
  );
  await byTestId(page, "save-episode").click();
  await expect(
    page.getByText("The start time can't be in the future."),
  ).toBeVisible();
  await page.goto("/timeline");
  await expect(byTestId(page, "timeline-empty")).toBeVisible();
});

test("C10 red flag: banner first with tel:112, indicator in Timeline", async ({
  page,
}) => {
  await page.goto("/log");
  await page.getByText("More symptoms").click();
  await byTestId(page, "symptom-throat_swelling").click();
  await byTestId(page, "severity-2").click();
  await byTestId(page, "save-episode").click();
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
  await page.goto("/log");
  await byTestId(page, "symptom-sneezing").click();
  await byTestId(page, "severity-1").click();
  await byTestId(page, "notes").fill("Mild, fine after an hour");
  await byTestId(page, "save-episode").click();
  await expect(byTestId(page, "save-success")).toBeVisible();
  await expect(byTestId(page, "emergency-banner")).toHaveCount(0);
});

test("Log screen has no serious axe violations", async ({ page }) => {
  await page.goto("/log");
  await expect(byTestId(page, "save-episode")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});
