import { expect, test } from "@playwright/test";
import { byTestId } from "./helpers.js";

test.use({ locale: "de-DE" });

test("C11 red flag from German notes shows the German message first", async ({
  page,
}) => {
  await page.goto("/log");
  await expect(
    page.getByRole("heading", { name: "Wie geht's dir gerade?" }),
  ).toBeVisible();
  await byTestId(page, "symptom-hives").click();
  await byTestId(page, "severity-2").click();
  await byTestId(page, "notes").fill(
    "Nach dem Wespenstich bin ich kurz ohnmächtig geworden",
  );
  await byTestId(page, "save-episode").click();
  const banner = byTestId(page, "emergency-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("ruf sofort 112 an");
});
