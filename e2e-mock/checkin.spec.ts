import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-044, AAI-071 on the demo build: "Fine" on Today stores a symptom-free check-in.
test("Today: Fine saves a check-in, tapping it again takes it back", async ({
  page,
}) => {
  const stored = () =>
    page.evaluate(
      () =>
        (
          JSON.parse(
            localStorage.getItem("allergyai.demo.v1.checkins") ?? "[]",
          ) as unknown[]
        ).length,
    );
  await page.goto("/log");
  await byTestId(page, "face-0").click();
  await expect(
    page.getByRole("heading", { name: "Lovely. Enjoy it!" }),
  ).toBeVisible();
  expect(await stored()).toBe(1);
  await expectNoSeriousA11yViolations(page);

  await byTestId(page, "face-0").click();
  await expect(
    page.getByRole("heading", { name: "How are you feeling?" }),
  ).toBeVisible();
  expect(await stored()).toBe(0);
});
