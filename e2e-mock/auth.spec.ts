import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-012 on the demo build: sign out → guarded routes closed → sign in with a code → app.
test("sign out, guarded routes, sign in with a code", async ({ page }) => {
  await page.goto("/settings");
  await byTestId(page, "sign-out").click();
  await expect(
    page.getByRole("heading", { name: "What might be behind your bad days?" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await byTestId(page, "auth-email").fill("demo@example.org");
  await byTestId(page, "auth-send").click();
  await byTestId(page, "auth-code").fill("123456");
  await expectNoSeriousA11yViolations(page);
  await byTestId(page, "auth-verify").click();
  await expect(
    page.getByRole("heading", { name: "How are you feeling?" }),
  ).toBeVisible();
});
