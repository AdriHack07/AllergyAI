import { readFile } from "node:fs/promises";
import { test as base, expect, type Page, type Route } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  openLog,
  skipSetup,
} from "../e2e-mock/helpers.js";

// AAI-090: the on-phone release as a new user meets it. Open-Meteo is answered from
// fixtures/; any other request that leaves this machine fails the test.

const POLLEN_TYPE = /alder|birch|grass|mugwort|olive|ragweed/i;

const fixture = async (name: string) =>
  JSON.parse(
    await readFile(
      new URL(`../fixtures/providers/open-meteo/${name}.json`, import.meta.url),
      "utf8",
    ),
  ) as { hourly?: { time: string[] } };

const FORECAST = "forecast-vienna-2026-04-14";
const FIXTURES: Record<string, string> = {
  "geocoding-api.open-meteo.com": "geocoding-vienna",
  "api.open-meteo.com": FORECAST,
  "archive-api.open-meteo.com": "archive-vienna-2026-04-14",
  "air-quality-api.open-meteo.com": "air-quality-vienna-2026-04-14",
};

interface Network {
  /** True while Open-Meteo can't be reached. */
  offline: boolean;
  /** Every Open-Meteo URL the app asked for. */
  sent: URL[];
}

const test = base.extend<{ network: Network }>({
  network: [
    async ({ context }, use) => {
      const network: Network = { offline: false, sent: [] };
      const unexpected: string[] = [];
      const errors: string[] = [];
      context.on("weberror", (e) => errors.push(e.error().message));
      await context.route("**/*", async (route: Route) => {
        const url = new URL(route.request().url());
        if (url.hostname === "127.0.0.1") return route.continue();
        const name = url.protocol === "https:" && FIXTURES[url.hostname];
        if (!name) {
          unexpected.push(url.href);
          return route.abort();
        }
        if (network.offline) return route.abort("internetdisconnected");
        network.sent.push(url);
        const body = await fixture(name);
        // The recorded day is moved to the day that was asked for.
        const day = url.searchParams.get("start_date");
        if (body.hourly && day)
          body.hourly.time = body.hourly.time.map((t) => day + t.slice(10));
        return route.fulfill({
          json: body,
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

/** Only rounded coordinates, a day and fixed settings; or the typed city name. */
function expectNoPersonalData(sent: URL[]): void {
  for (const url of sent) {
    const q = Object.fromEntries(url.searchParams);
    if (url.hostname.startsWith("geocoding-")) {
      expect(Object.keys(q).sort()).toEqual([
        "count",
        "format",
        "language",
        "name",
      ]);
      expect("Vienna").toContain(q.name);
      continue;
    }
    expect(Object.keys(q).sort()).toEqual([
      "end_date",
      "hourly",
      "latitude",
      "longitude",
      "start_date",
      "timezone",
      "wind_speed_unit",
    ]);
    expect([q.latitude, q.longitude, q.timezone]).toEqual([
      "48.21",
      "16.37",
      "GMT",
    ]);
    expect(q.start_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
}

test("first start to delete everything", async ({ page, context, network }) => {
  test.setTimeout(150_000);

  await test.step("onboarding, no sign-in; health consent only", async () => {
    await page.goto("/");
    await expect(heading(page, "Welcome")).toBeVisible();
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
    expect(network.sent.map((u) => u.hostname)).toEqual(
      expect.arrayContaining(
        Object.keys(FIXTURES).filter((h) => !/^arc/.test(h)),
      ),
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
    await expect(heading(page, "Welcome")).toHaveCount(0);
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
    await expect(heading(page, "Willkommen")).toBeVisible();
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
