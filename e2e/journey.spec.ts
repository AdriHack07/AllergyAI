import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import {
  byTestId,
  expectNoSeriousA11yViolations,
  expectSaved,
  openLog,
  skipSetup,
} from "../e2e-mock/helpers.js";
import {
  localServiceRoleKey,
  localSupabase,
  otpFromMailpit,
} from "../supabase/integration/local.js";

// AAI-037: the whole journey on the Supabase build.

// Failed calls to the local stack show up in the CI log next to the failing step.
test.beforeEach(({ page }) => {
  const { apiUrl } = localSupabase();
  page.on("response", (r) => {
    if (r.url().startsWith(apiUrl) && r.status() >= 400)
      console.log(
        `[stack] ${String(r.status())} ${r.request().method()} ${new URL(r.url()).pathname}`,
      );
  });
  page.on("pageerror", (e) => {
    console.log(`[page] ${e.message}`);
  });
});

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name });

async function expectSignedOut(page: Page): Promise<void> {
  for (const route of ["/log", "/timeline", "/report", "/settings"]) {
    await page.goto(route);
    await expect(
      heading(page, "What might be behind your bad days?"),
      route,
    ).toBeVisible();
    await expect(byTestId(page, "face-0"), route).toHaveCount(0);
  }
}

/** Signs in with the emailed code (a fresh address unless one is given) and returns it. */
async function signIn(page: Page, address?: string): Promise<string> {
  const { mailpitUrl } = localSupabase();
  await expect(heading(page, "Sign in")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  // Right after `supabase start` the auth service may still send its default link-only
  // email for a few seconds, so a new address is tried until a code arrives.
  for (let attempt = 0; attempt < 6; attempt++) {
    const email = address ?? `e2e-${randomUUID()}@example.test`;
    // Only the code asked for now may be found.
    await fetch(`${mailpitUrl}/api/v1/search?query=to:${email}`, {
      method: "DELETE",
    });
    await byTestId(page, "auth-email").fill(email);
    await byTestId(page, "auth-send").click();
    await expect(
      byTestId(page, "auth-code"),
      "the app did not accept the address; see [stack] lines above",
    ).toBeVisible();
    const code = await otpFromMailpit(mailpitUrl, email, 5_000).catch(
      () => null,
    );
    if (code) {
      await expectNoSeriousA11yViolations(page);
      await byTestId(page, "auth-code").fill(code);
      await byTestId(page, "auth-verify").click();
      return email;
    }
    await page.getByRole("button", { name: "Use a different email" }).click();
  }
  throw new Error("no sign-in code reached Mailpit for six addresses");
}

/** Reads the local database as the service role, past Row Level Security. */
function database() {
  const admin = createClient(localSupabase().apiUrl, localServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return async (table: string, column: string, value: string) => {
    const { data, error } = await admin
      .from(table)
      .select("*")
      .eq(column, value)
      .overrideTypes<Record<string, unknown>[], { merge: false }>();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data;
  };
}

// Only used when the person asks for their place (the itchy-eyes entry).
test.use({
  geolocation: { latitude: 48.2082, longitude: 16.3738 },
  permissions: ["geolocation"],
});

test("signed out: health screens are closed", async ({ page }) => {
  await expectSignedOut(page);
  await expectNoSeriousA11yViolations(page);
});

test("onboarding, consent, three episodes, edit, delete, report, fine day, export, delete account", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const rows = database();
  let userId = "";
  let email = "";

  await test.step("onboarding and email-code sign-in", async () => {
    await page.goto("/");
    await expect(
      heading(page, "What might be behind your bad days?"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    email = await signIn(page);
  });

  await test.step("consent: nothing pre-ticked, health and AI given", async () => {
    await expect(heading(page, "Your consent")).toBeVisible();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "consent-health_data").click();
    await byTestId(page, "consent-ai_processing").click();
    await byTestId(page, "consent-continue").click();
    await skipSetup(page, { reminder: false });
    await expect(heading(page, "How are you feeling?")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    userId = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) =>
        k.endsWith("-auth-token"),
      );
      const session = JSON.parse(localStorage.getItem(key ?? "") ?? "null") as {
        user: { id: string };
      } | null;
      return session?.user.id ?? "";
    });
    expect(userId, "no session in localStorage").not.toBe("");
    const consents = await rows("consents", "user_id", userId);
    expect(consents.map((c) => c.consent_type).sort()).toEqual([
      "ai_processing",
      "health_data",
    ]);
  });

  await test.step("log three episodes, one with a red flag", async () => {
    // Face, then symptom: saved in two taps (AAI-017, at most five).
    await openLog(page, "sneezing", 1);
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "add-location").click();
    await byTestId(page, "exposure-animals").click();
    await byTestId(page, "part-done").click();
    await expect
      .poll(async () => {
        const [e] = await rows("episodes", "user_id", userId);
        return e
          ? (await rows("episode_exposures", "episode_id", String(e.id))).length
          : 0;
      })
      .toBe(1);
    await byTestId(page, "sheet-close").click();

    // This one gets a place, so the server looks up its weather (AAI-023).
    await openLog(page, "itchy_eyes", 2);
    await byTestId(page, "add-location").click();
    await byTestId(page, "location-use-mine").click();
    await expect(byTestId(page, "location-chosen")).toBeVisible();
    await byTestId(page, "part-done").click();
    await expectSaved(page);
    await byTestId(page, "sheet-close").click();

    await openLog(page, "throat_swelling", 2);
    const banner = byTestId(page, "emergency-banner");
    await expect(banner).toContainText("call 112");
    await expect(byTestId(page, "emergency-call")).toHaveAttribute(
      "href",
      "tel:112",
    );
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "sheet-close").click();

    await expect
      .poll(async () => (await rows("episodes", "user_id", userId)).length)
      .toBe(3);
    const flagged = (await rows("episodes", "user_id", userId)).filter(
      (e) => e.red_flag === true,
    );
    expect(flagged).toHaveLength(1);
  });

  const idOf = async (symptom: string) => {
    for (const e of await rows("episodes", "user_id", userId)) {
      const found = await rows("episode_symptoms", "episode_id", String(e.id));
      if (found.some((s) => s.symptom_code === symptom)) return String(e.id);
    }
    throw new Error(`no episode with ${symptom} in the database`);
  };
  const options = (name: string) =>
    page.getByRole("button", { name: `Options for ${name}` });

  await test.step("History lists them; the one with a place has its weather", async () => {
    const id = await idOf("itchy_eyes");
    await expect
      .poll(async () =>
        (await rows("context_snapshots", "episode_id", id)).map(
          (r) => r.status,
        ),
      )
      .toEqual(["ok"]);

    await page.goto("/timeline");
    await expect(byTestId(page, "history-day")).toHaveText("Today");
    for (const name of ["Sneezing", "Itchy eyes", "Swelling of the throat"])
      await expect(options(name)).toBeVisible();
    await expect(page.getByText("⚠ Emergency message shown")).toBeVisible();
    await expect(byTestId(page, "context-card")).toContainText("Pollen");
    await expect(byTestId(page, "context-attribution")).toContainText(
      "Open-Meteo",
    );
    // The other two have no place.
    await expect(
      page.getByText(/no weather, pollen or air-quality data/),
    ).toHaveCount(2);
    await expectNoSeriousA11yViolations(page);
  });

  await test.step("edit the severity of one", async () => {
    const id = await idOf("sneezing");
    await options("Sneezing").click();
    await byTestId(page, "episode-edit").click();
    await byTestId(page, "face-3").click();
    await byTestId(page, "sheet-close").click();
    await expect
      .poll(async () => (await rows("episodes", "id", id))[0]?.severity)
      .toBe(3);
    await page.reload();
    await expect(page.getByText(/^Awful, \d/)).toBeVisible();
  });

  await test.step("delete one: no row remains", async () => {
    const id = await idOf("sneezing");
    const children = ["episode_symptoms", "episode_exposures"];
    for (const table of children)
      expect(await rows(table, "episode_id", id), table).toHaveLength(1);
    await options("Sneezing").click();
    await byTestId(page, "episode-delete").click();
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "delete-confirm").click();
    await expect(options("Sneezing")).toHaveCount(0);
    await expect.poll(() => rows("episodes", "id", id)).toEqual([]);
    for (const table of [...children, "context_snapshots"])
      expect(await rows(table, "episode_id", id), table).toEqual([]);
    await page.reload();
    await expect(options("Itchy eyes")).toBeVisible();
    await expect(options("Sneezing")).toHaveCount(0);
  });

  await test.step("Analysis counts them; a report is written and kept", async () => {
    await page.goto("/trends");
    await expect(byTestId(page, "week-total")).toContainText("2");
    await expectNoSeriousA11yViolations(page);
    // Buys Premium in the demo store (playwright.config.ts).
    await page.evaluate(() => {
      localStorage.setItem("allergyai.demo.v1.premium", "1");
    });
    await page.goto("/report");
    await byTestId(page, "report-create").click();
    await expect(byTestId(page, "report-status")).toBeVisible();
    await expect(byTestId(page, "emergency-banner")).toContainText("112");
    await expect(byTestId(page, "report-footer")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    expect(await rows("reports", "user_id", userId)).toHaveLength(1);
    await page.reload();
    await expect(byTestId(page, "report-status")).toBeVisible();
    await expect(byTestId(page, "report-generate-again")).toBeDisabled();
  });

  await test.step("a fine day is saved to the account", async () => {
    await page.goto("/log");
    await byTestId(page, "face-0").click();
    await expect
      .poll(async () => (await rows("check_ins", "user_id", userId)).length)
      .toBe(1);
  });

  await test.step("export: the server's copy of the logged entries", async () => {
    await page.goto("/settings");
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "open-data").click();
    const [json] = await Promise.all([
      page.waitForEvent("download"),
      byTestId(page, "export-json").click(),
    ]);
    const bundle = JSON.parse(await readFile(await json.path(), "utf8")) as {
      source: string;
      episodes: { symptoms: string[] }[];
      check_ins: unknown[];
    };
    expect(bundle.source).toBe("server");
    expect(bundle.check_ins).toHaveLength(1);
    expect(bundle.episodes.flatMap((e) => e.symptoms).sort()).toEqual([
      "itchy_eyes",
      "throat_swelling",
    ]);
    await expect(byTestId(page, "export-result")).toHaveText(
      "Your file is ready.",
    );
    await expectNoSeriousA11yViolations(page);
  });

  await test.step("delete the account: nothing is left", async () => {
    const ids = (await rows("episodes", "user_id", userId)).map((e) =>
      String(e.id),
    );
    await byTestId(page, "wipe").click();
    await expectNoSeriousA11yViolations(page);
    await byTestId(page, "wipe-yes").click();
    await expect(byTestId(page, "wipe-done")).toHaveText(
      "Your account and your data were deleted.",
    );
    const tables = ["episodes", "check_ins", "profiles", "consents", "reports"];
    for (const table of [...tables, "context_snapshots", "inference_audit"])
      expect(await rows(table, "user_id", userId), table).toEqual([]);
    for (const id of ids)
      expect(await rows("episode_symptoms", "episode_id", id)).toEqual([]);
    await expectSignedOut(page);
  });

  await test.step("the same address starts with an empty app", async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Continue" }).click();
    await signIn(page, email);
    await expect(heading(page, "Your consent")).toBeVisible();
    await byTestId(page, "consent-health_data").click();
    await byTestId(page, "consent-continue").click();
    await skipSetup(page, { reminder: false });
    await page.goto("/timeline");
    await expect(byTestId(page, "timeline-empty")).toBeVisible();
  });
});
