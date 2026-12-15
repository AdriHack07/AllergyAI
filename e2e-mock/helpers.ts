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

export async function quickLog(
  page: Page,
  symptom: string,
  severity: number,
  customStart?: string,
): Promise<void> {
  await page.goto("/log");
  await byTestId(page, `symptom-${symptom}`).click();
  await byTestId(page, `severity-${String(severity)}`).click();
  if (customStart) {
    await byTestId(page, "onset-earlier").click();
    await byTestId(page, "custom-start").fill(customStart);
  }
  await byTestId(page, "save-episode").click();
  await expect(byTestId(page, "save-success")).toBeVisible();
}

export function localDateTime(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}
