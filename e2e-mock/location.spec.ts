import { expect, test } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  expectSaved,
  openLog,
} from "./helpers.js";

test("manual city search sets a rounded location and the episode gets context", async ({
  page,
}) => {
  await openLog(page, "sneezing", 1);
  await byTestId(page, "add-location").click();
  await byTestId(page, "place-search").fill("Wien");
  await byTestId(page, "place-vienna").click();
  await expect(byTestId(page, "location-chosen")).toContainText("Vienna");
  await byTestId(page, "part-done").click();
  await expectSaved(page);
  const stored = () =>
    page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("allergyai.demo.v1.episodes") ?? "[]",
        ) as {
          location: unknown;
          context: { status: string } | null;
        }[],
    );
  expect((await stored())[0]?.location).toEqual({
    lat: 48.21,
    lon: 16.37,
    source: "manual_place",
  });
  // The weather is looked up after saving.
  await expect
    .poll(async () => (await stored())[0]?.context?.status)
    .toBe("ok");
});

test.describe("device location", () => {
  test.use({
    geolocation: { latitude: 47.070714, longitude: 15.439504 },
    permissions: ["geolocation"],
  });
  test("is rounded to 2 decimals before it is stored", async ({ page }) => {
    await openLog(page, "cough", 2);
    await byTestId(page, "add-location").click();
    await byTestId(page, "location-use-mine").click();
    await expect(byTestId(page, "location-chosen")).toBeVisible();
    await byTestId(page, "part-done").click();
    await expectSaved(page);
    const raw = await page.evaluate(
      () => localStorage.getItem("allergyai.demo.v1.episodes") ?? "",
    );
    expect(raw).toContain('"lat":47.07,"lon":15.44');
    expect(raw).not.toContain("47.0707");
  });
});

test.describe("location denied", () => {
  test.use({ permissions: [] });
  test("shows the city search and still saves", async ({ page }) => {
    await openLog(page, "sneezing", 1);
    await byTestId(page, "add-location").click();
    await byTestId(page, "location-use-mine").click();
    await expect(byTestId(page, "location-failed")).toBeVisible();
    await expect(byTestId(page, "place-search")).toBeVisible();
    await byTestId(page, "part-done").click();
    await expectSaved(page);
  });
});

test("History shows weather, pollen and air quality with attribution", async ({
  page,
}) => {
  await openLog(page, "itchy_eyes", 2);
  await byTestId(page, "add-location").click();
  await byTestId(page, "place-search").fill("Berlin");
  await byTestId(page, "place-berlin").click();
  await byTestId(page, "part-done").click();
  await expectSaved(page);
  await page.goto("/timeline");
  await expect(byTestId(page, "context-card")).toContainText("Pollen");
  await expect(byTestId(page, "context-card")).toContainText("Air,");
  await expect(byTestId(page, "context-attribution")).toContainText(
    "Open-Meteo",
  );
  await expectNoSeriousA11yViolations(page);
});
