import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

test("manual city search sets a rounded location and the episode gets context", async ({
  page,
}) => {
  await page.goto("/log");
  await byTestId(page, "symptom-sneezing").click();
  await byTestId(page, "severity-1").click();
  await byTestId(page, "place-search").fill("Wien");
  await byTestId(page, "place-vienna").click();
  await expect(byTestId(page, "location-chosen")).toContainText("Vienna");
  await byTestId(page, "save-episode").click();
  await expect(byTestId(page, "save-success")).toBeVisible();
  const stored = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem("allergyai.demo.v1.episodes") ?? "[]",
      ) as {
        location: unknown;
        context: { status: string } | null;
      }[],
  );
  expect(stored[0]?.location).toEqual({
    lat: 48.21,
    lon: 16.37,
    source: "manual_place",
  });
  expect(stored[0]?.context?.status).toBe("ok");
});

test.describe("device location", () => {
  test.use({
    geolocation: { latitude: 47.070714, longitude: 15.439504 },
    permissions: ["geolocation"],
  });
  test("is rounded to 2 decimals before it is stored", async ({ page }) => {
    await page.goto("/log");
    await byTestId(page, "symptom-cough").click();
    await byTestId(page, "severity-2").click();
    await byTestId(page, "location-use-mine").click();
    await expect(byTestId(page, "location-chosen")).toBeVisible();
    await byTestId(page, "save-episode").click();
    await expect(byTestId(page, "save-success")).toBeVisible();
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
    await page.goto("/log");
    await byTestId(page, "location-use-mine").click();
    await expect(byTestId(page, "location-failed")).toBeVisible();
    await byTestId(page, "symptom-sneezing").click();
    await byTestId(page, "severity-1").click();
    await byTestId(page, "save-episode").click();
    await expect(byTestId(page, "save-success")).toBeVisible();
  });
});

test("episode detail shows weather, pollen and air quality with attribution", async ({
  page,
}) => {
  await page.goto("/log");
  await byTestId(page, "symptom-itchy_eyes").click();
  await byTestId(page, "severity-2").click();
  await byTestId(page, "place-search").fill("Berlin");
  await byTestId(page, "place-berlin").click();
  await byTestId(page, "save-episode").click();
  await expect(byTestId(page, "save-success")).toBeVisible();
  await page.goto("/timeline");
  await page.getByRole("link", { name: /Itchy eyes/ }).click();
  const card = byTestId(page, "context-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Birch");
  await expect(byTestId(page, "context-attribution")).toContainText(
    "Open-Meteo",
  );
  await expectNoSeriousA11yViolations(page);
});
