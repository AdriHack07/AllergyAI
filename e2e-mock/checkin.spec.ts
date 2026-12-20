import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-044 on the demo build: "I feel fine" check-ins from the Log screen.
test("Log: save a symptom-free check-in", async ({ page }) => {
  await page.goto("/log");
  await expect(byTestId(page, "checkin-count")).toHaveText(
    "0 symptom-free check-ins in the last 90 days.",
  );
  await byTestId(page, "checkin-save").click();
  await expect(byTestId(page, "checkin-saved")).toHaveText("✓ Check-in saved.");
  await expect(byTestId(page, "checkin-count")).toHaveText(
    "1 symptom-free check-in in the last 90 days.",
  );
  await expectNoSeriousA11yViolations(page);

  // Kept after a reload.
  await page.reload();
  await expect(byTestId(page, "checkin-count")).toHaveText(
    "1 symptom-free check-in in the last 90 days.",
  );

  // The user can see and delete check-ins.
  await byTestId(page, "checkin-toggle-list").click();
  await page.getByRole("button", { name: /^Delete check-in from / }).click();
  await expect(byTestId(page, "checkin-count")).toHaveText(
    "0 symptom-free check-ins in the last 90 days.",
  );
});
