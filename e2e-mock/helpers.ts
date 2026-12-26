import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Zero serious/critical axe violations on the current page. The router sets
 * document.title in an effect after the first render, so wait for it first:
 * scanning earlier reported a spurious `document-title` violation (flaky). If
 * the title never appears, the wait times out and the test still fails.
 */
export async function expectNoSeriousA11yViolations(page: Page): Promise<void> {
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  expect(bad).toEqual([]);
}

/** Visible element by test id (the router keeps hidden screens in the DOM). */
export const byTestId = (page: Page, id: string) =>
  page.locator(`[data-testid="${id}"]:visible`);

/** Skips the questions after consent (AAI-180); the web release has no reminder question. */
export async function skipSetup(
  page: Page,
  { reminder = true } = {},
): Promise<void> {
  await expect(byTestId(page, "place-search")).toBeVisible();
  await byTestId(page, "setup-skip").click();
  if (!reminder) return;
  await expect(byTestId(page, "setup-remind")).toBeVisible();
  await byTestId(page, "setup-skip").click();
}

/** Picks a symptom in the logging popup; less common ones sit under "Other". */
export async function pickSymptom(page: Page, symptom: string): Promise<void> {
  const pill = byTestId(page, `symptom-${symptom}`);
  if ((await pill.count()) > 0) {
    await pill.click();
    return;
  }
  await byTestId(page, "symptom-other").click();
  await pill.click();
}

/** Logs through the popup: face, symptom, saved. Leaves the popup open. */
export async function openLog(
  page: Page,
  symptom: string,
  severity: number,
): Promise<void> {
  await page.goto("/log");
  await byTestId(page, `face-${String(severity)}`).click();
  await pickSymptom(page, symptom);
  await expectSaved(page);
}

export async function expectSaved(page: Page): Promise<void> {
  await expect(
    page.getByRole("heading", { name: /^(Saved|Gespeichert)$/ }),
  ).toBeVisible();
}

export async function quickLog(
  page: Page,
  symptom: string,
  severity: number,
  customStart?: string,
): Promise<void> {
  await openLog(page, symptom, severity);
  if (customStart) {
    await byTestId(page, "add-time").click();
    await byTestId(page, "custom-start").fill(customStart.replace(" ", "T"));
    await byTestId(page, "part-done").click();
  }
  await byTestId(page, "sheet-close").click();
  await expect(byTestId(page, "sheet-close")).toHaveCount(0);
}

export function localDateTime(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

/** Turns the demo Premium on; loads the app once to reach its storage. */
export async function withPremium(page: Page) {
  await page.goto("/log");
  await page.evaluate(() => {
    localStorage.setItem("allergyai.demo.v1.premium", "1");
  });
}
