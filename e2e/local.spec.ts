import { readFile } from "node:fs/promises";
import { test as base, expect, type Page, type Route } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  openLog,
  skipSetup,
} from "../e2e-mock/helpers.js";

// AAI-090: the on-phone release as a new user meets it. Our weather function (AAI-140) is
// answered here; any other request that leaves this machine fails the test.

const POLLEN_TYPE = /alder|birch|grass|mugwort|olive|ragweed/i;

const PLACES = [
  {
    id: "2761369",
    name: "Vienna",
    country: "Austria",
    coords: { lat: 48.21, lon: 16.37 },
  },
];
const CONTEXT = {
  status: "ok",
  temperature_c: 11.4,
  humidity_pct: 62,
  wind_kmh: 9.7,
  precipitation_mm: 0,
  pressure_hpa: 996.3,
  pollen_grains_m3: {
    alder: 0,
    birch: 84.2,
    grass: 1.1,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 31,
  source: "open-meteo-forecast",
  attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
};

interface Sent {
  kind: string;
  [field: string]: unknown;
}
interface Network {
  /** True while the weather function can't be reached. */
  offline: boolean;
  /** Everything the app sent to it. */
  sent: Sent[];
}

const test = base.extend<{ network: Network }>({
  network: [
    async ({ context }, use) => {
      const network: Network = { offline: false, sent: [] };
      const unexpected: string[] = [];
      const errors: string[] = [];
      context.on("weberror", (e) => errors.push(e.error().message));
      await context.route("**/*", async (route: Route) => {
        const request = route.request();
        if (new URL(request.url()).hostname === "127.0.0.1")
          return route.continue();
        // Compared in full, so nothing personal can be in the address.
        if (request.url() !== process.env.E2E_WEATHER_URL) {
          unexpected.push(request.url());
          return route.abort();
        }
        if (network.offline) return route.abort("internetdisconnected");
        const body = request.postDataJSON() as Sent;
        network.sent.push(body);
        return route.fulfill({
          json:
            body.kind === "places" ? { places: PLACES } : { context: CONTEXT },
          headers: { "access-control-allow-origin": "*" },
        });
      });
      await use(network);
      expect(unexpected, "requests that left localhost").toEqual([]);
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });

const options = (page: Page, name: string) =>
  page.getByRole("button", { name: `Options for ${name}` });

interface Entry {
  symptoms: string[];
  location: unknown;
  context: { status: string } | null;
}
const entries = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem("allergyai.demo.v1.episodes") ?? "[]",
      ) as Entry[],
  );

/** No account and nothing that says demo. */
async function expectReleaseBuild(page: Page): Promise<void> {
  await expect(byTestId(page, "demo-banner")).toHaveCount(0);
  await expect(byTestId(page, "auth-email")).toHaveCount(0);
  await expect(page.getByText(/\bdemo\b/i)).toHaveCount(0);
}

/** Only rounded coordinates and the hour; or the typed city name. */
function expectNoPersonalData(sent: Sent[]): void {
  for (const body of sent) {
    if (body.kind === "places") {
      expect(body).toEqual({
        kind: "places",
        query: expect.any(String) as unknown,
        language: "en",
      });
      expect("Vienna").toContain(body.query);
      continue;
    }
    expect(body).toEqual({
      kind: "context",
      lat: 48.21,
      lon: 16.37,
      at: expect.stringMatching(/T\d\d:00:00\.000Z$/) as unknown,
    });
  }
}

test("first start to delete everything", async ({ page, context, network }) => {
  test.setTimeout(150_000);

  await test.step("onboarding, no sign-in; health consent only", async () => {
    await page.goto("/");
    await expect(
      heading(page, "What might be behind your bad days?"),
    ).toBeVisible();
    await expectReleaseBuild(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(heading(page, "Your consent")).toBeVisible();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await expect(byTestId(page, "consent-health_data")).toBeVisible();
    await expect(byTestId(page, "consent-ai_processing")).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "consent-health_data").click();
    await byTestId(page, "consent-continue").click();
    await expect(byTestId(page, "setup-skip")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    // The web can't plan notifications, so only the home question is asked here.
    await skipSetup(page, { reminder: false });
    await expect(heading(page, "How are you feeling?")).toBeVisible();
    await expectReleaseBuild(page);
  });

  await test.step("a two-tap log", async () => {
    await byTestId(page, "face-1").click();
    await byTestId(page, "symptom-sneezing").click();
    await expect(heading(page, "Saved")).toBeVisible();
    await expect.poll(async () => (await entries(page)).length).toBe(1);
  });

  await test.step("location by city search", async () => {
    expect(network.sent).toEqual([]);
    await byTestId(page, "add-location").click();
    await byTestId(page, "place-search").fill("Vienna");
    await byTestId(page, "place-2761369").click();
    await expect(byTestId(page, "location-chosen")).toContainText("Vienna");
    await byTestId(page, "part-done").click();
    await byTestId(page, "sheet-close").click();
    await expect
      .poll(async () => (await entries(page))[0]?.context?.status)
      .toBe("ok");
    expect((await entries(page))[0]?.location).toEqual({
      lat: 48.21,
      lon: 16.37,
      source: "manual_place",
    });
    expect(network.sent.map((b) => b.kind)).toEqual(
      expect.arrayContaining(["places", "context"]),
    );
    expectNoPersonalData(network.sent);
  });

  await test.step("a Fine check-in", async () => {
    await byTestId(page, "face-0").click();
    await expect(heading(page, "Lovely. Enjoy it!")).toBeVisible();
  });

  await test.step("Bad with a red-flag symptom: the emergency message first", async () => {
    await openLog(page, "throat_swelling", 2);
    const banner = byTestId(page, "emergency-banner");
    await expect(banner).toContainText("call 112");
    await expect(byTestId(page, "emergency-call")).toHaveAttribute(
      "href",
      "tel:112",
    );
    const [top, saved] = await Promise.all([
      banner.boundingBox(),
      heading(page, "Saved").boundingBox(),
    ]);
    expect(top?.y).toBeLessThan(saved?.y ?? 0);
    await byTestId(page, "sheet-close").click();
  });

  await test.step("History shows weather and pollen", async () => {
    await page.goto("/timeline");
    await expect(byTestId(page, "context-card")).toContainText("Pollen");
    await expect(byTestId(page, "context-card")).toContainText("°C");
    await expect(byTestId(page, "context-attribution")).toContainText(
      "Open-Meteo",
    );
    await expect(page.getByText("⚠ Emergency message shown")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(POLLEN_TYPE);
    await expectNoSeriousA11yViolations(page);
  });

  await test.step("logged offline, weather filled in at the next start", async () => {
    await page.goto("/settings");
    await byTestId(page, "open-home").click();
    await byTestId(page, "place-search").fill("Vienna");
    await byTestId(page, "place-2761369").click();
    await page.goto("/log");
    await expect(byTestId(page, "face-2")).toBeVisible();
    network.offline = true;
    await context.setOffline(true);
    await byTestId(page, "face-2").click();
    await byTestId(page, "symptom-itchy_eyes").click();
    await expect(heading(page, "Saved")).toBeVisible();
    const offline = async () =>
      (await entries(page)).find((e) => e.symptoms.includes("itchy_eyes"));
    await expect
      .poll(async () => (await offline())?.context?.status)
      .toBe("unavailable");
    await byTestId(page, "sheet-close").click();
    network.offline = false;
    await context.setOffline(false);
    const before = network.sent.length;
    await page.reload();
    await expect
      .poll(async () => (await offline())?.context?.status)
      .toBe("ok");
    expectNoPersonalData(network.sent.slice(before));
  });

  await test.step("the next start opens Today, not the welcome screen", async () => {
    await page.goto("/");
    await expect(heading(page, "How are you feeling?")).toBeVisible();
    await expect(
      heading(page, "What might be behind your bad days?"),
    ).toHaveCount(0);
  });

  await test.step("reload keeps everything; edit; delete", async () => {
    await page.goto("/timeline");
    await page.reload();
    for (const name of ["Sneezing", "Itchy eyes", "Swelling of the throat"])
      await expect(options(page, name)).toBeVisible();
    await expect(options(page, "You felt fine")).toBeVisible();

    await options(page, "Itchy eyes").click();
    await byTestId(page, "episode-edit").click();
    await byTestId(page, "face-3").click();
    await byTestId(page, "sheet-close").click();
    await page.reload();
    await expect(page.getByText(/^Awful, \d/)).toBeVisible();

    await options(page, "Sneezing").click();
    await byTestId(page, "episode-delete").click();
    await byTestId(page, "delete-confirm").click();
    await expect(options(page, "Sneezing")).toHaveCount(0);
    await page.reload();
    await expect(options(page, "Itchy eyes")).toBeVisible();
    await expect(options(page, "Sneezing")).toHaveCount(0);
  });

  await test.step("free version: Analysis is locked and names nothing", async () => {
    for (const route of ["/trends", "/report"]) {
      await page.goto(route);
      await expect(byTestId(page, "premium-locked")).toBeVisible();
      await expect(page.locator('[data-testid^="factor-"]')).toHaveCount(0);
      await expect(byTestId(page, "report-create")).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText(POLLEN_TYPE);
      await expect(page.locator("body")).not.toContainText(
        /possible trigger:/i,
      );
      await expectReleaseBuild(page);
    }
  });

  await test.step("paywall copes with purchases being unavailable", async () => {
    await byTestId(page, "premium-open").click();
    await expect(byTestId(page, "paywall-message")).toBeVisible();
    await expect(byTestId(page, "paywall-buy")).toHaveCount(0);
    await expect(byTestId(page, "paywall-restore")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(POLLEN_TYPE);
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "paywall-close").click();
    await expect(byTestId(page, "premium-locked")).toBeVisible();
  });

  await test.step("export holds the entries", async () => {
    await page.goto("/settings");
    await expectReleaseBuild(page);
    await byTestId(page, "open-data").click();
    const [json] = await Promise.all([
      page.waitForEvent("download"),
      byTestId(page, "export-json").click(),
    ]);
    const bundle = JSON.parse(await readFile(await json.path(), "utf8")) as {
      episodes: { symptoms: string[] }[];
      check_ins: unknown[];
    };
    expect(bundle.episodes.flatMap((e) => e.symptoms).sort()).toEqual([
      "itchy_eyes",
      "throat_swelling",
    ]);
    expect(bundle.check_ins).toHaveLength(1);
  });

  await test.step("consent withdrawn: export and delete stay reachable", async () => {
    await page.goto("/settings");
    await byTestId(page, "open-privacy").click();
    await byTestId(page, "consent-toggle-health_data").click();
    await expect(byTestId(page, "consent-health_data")).toBeVisible();
    await expect(byTestId(page, "export-json")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  await test.step("delete everything empties storage", async () => {
    await byTestId(page, "wipe").click();
    await byTestId(page, "wipe-yes").click();
    await expect(byTestId(page, "wipe-done")).toBeVisible();
    const left = await page.evaluate(() => [
      ...Object.keys(localStorage),
      ...Object.keys(sessionStorage),
    ]);
    expect(left).toEqual([]);
    await page.goto("/timeline");
    await expect(byTestId(page, "consent-health_data")).toBeVisible();
  });
});

test.describe("German", () => {
  test.use({ locale: "de-DE" });

  test("first start, consent and the emergency message", async ({ page }) => {
    await page.goto("/");
    await expect(
      heading(page, "Was könnte hinter deinen schlechten Tagen stecken?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Weiter" }).click();
    await expect(byTestId(page, "consent-ai_processing")).toHaveCount(0);
    await byTestId(page, "consent-health_data").click();
    await byTestId(page, "consent-continue").click();
    await expect(byTestId(page, "setup-skip")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    // The web can't plan notifications, so only the home question is asked here.
    await skipSetup(page, { reminder: false });
    await expect(heading(page, "Wie geht's dir gerade?")).toBeVisible();
    await expectReleaseBuild(page);
    await openLog(page, "throat_swelling", 2);
    await expect(byTestId(page, "emergency-banner")).toContainText(
      "ruf sofort 112 an",
    );
  });
});
