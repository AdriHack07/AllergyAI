/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { builtLegalPages, legalPaths } from "../src/legal.js";
import { PAGES } from "../src/pages-list.js";

const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).analyze()).violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`,
  );

// With LEGAL_PREVIEW=1 (build and test) this covers the legal drafts too.
const legal = builtLegalPages(process.env.LEGAL_PREVIEW).map(legalPaths);
for (const path of [...PAGES, ...legal].flatMap((p) => [p.en, p.de]))
  test(`${path} has no axe violations and no sideways scroll`, async ({
    page,
  }) => {
    await page.goto(path);
    expect(await axe(page)).toEqual([]);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(wide).toBeLessThanOrEqual(0);
  });

test("try-it phone: a face, a symptom, saved, reset (AAI-059)", async ({
  page,
}) => {
  await page.goto("/en/");
  const phone = page.getByRole("group", { name: /Try the app/ });
  await phone.getByRole("button", { name: "Bad" }).first().click();
  await phone.getByRole("button", { name: "Sneezing" }).click();
  await expect(page.getByText("Saved: Sneezing")).toBeAttached();
  await expect(phone.getByRole("button", { name: "Sneezing" })).toBeHidden({
    timeout: 5000,
  });
  await expect(phone.getByRole("button", { name: "Fine" })).toBeEnabled();
});

test("try-it phone works by keyboard only (AAI-059)", async ({ page }) => {
  await page.goto("/en/");
  const phone = page.getByRole("group", { name: /Try the app/ });
  await phone.getByRole("button", { name: "A bit" }).focus();
  await page.keyboard.press("Enter");
  await expect(phone.getByRole("button", { name: "Sneezing" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByText("Saved: Sneezing")).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(
    phone.getByRole("button", { name: "A bit" }).first(),
  ).toBeFocused();
});

test("the sky turns to night at the privacy section and stays readable (AAI-060)", async ({
  page,
}) => {
  await page.goto("/en/");
  await page.locator("#privacy h2").evaluate((el) => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
  });
  await expect(page.locator("html")).toHaveAttribute("data-sky", "night");
  await expect(page.locator(".sky")).toBeVisible();
  await page.waitForTimeout(1200); // colour transition
  const colour = (s: string) =>
    page.locator(s).evaluate((el) => getComputedStyle(el).color);
  expect(await colour("#privacy h2")).toBe("rgb(243, 242, 238)");
  expect(await colour("#privacy .stage .card")).toBe("rgb(28, 28, 30)");
});

test("reduced motion: no sky, the phone still works (AAI-060)", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ reducedMotion: "reduce", baseURL });
  await page.goto("/en/");
  await page.locator("#privacy").scrollIntoViewIfNeeded();
  await expect(page.locator(".sky")).toBeHidden();
  await page.getByRole("button", { name: "Fine" }).click();
  await expect(page.getByText("Saved. Lovely")).toBeAttached();
  await page.close();
});

test("a pollen grain names its plant (AAI-061)", async ({ page }) => {
  await page.goto("/en/");
  const grain = page.getByRole("button", {
    name: "Birch · pollen usually March to April",
  });
  const bubble = grain.locator("span");
  await expect(bubble).toBeHidden();
  await grain.focus();
  await expect(bubble).toBeVisible();
});

test("shaking the birch says bless you every third time (AAI-061)", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the tree is cut off on phones");
  await page.goto("/en/");
  const button = page.getByRole("button", { name: "Shake the birch" }).first();
  const at = { position: { x: 20, y: 40 } };
  await button.click(at);
  await expect(page.locator(".birch.shake")).toHaveCount(1);
  await button.click(at);
  await expect(page.getByText("Bless you!")).toHaveCount(0);
  await button.click(at);
  await expect(page.getByText("Bless you!")).toBeVisible();
});

test("pollen year: moving to April lights birch (AAI-062)", async ({
  page,
}) => {
  await page.goto("/en/");
  const slider = page.getByRole("slider", { name: "Month" });
  const birch = page.getByRole("listitem").filter({ hasText: "Birch" });
  await slider.fill("0");
  await expect(birch).toContainText("None");
  await slider.fill("3");
  await expect(birch).toContainText("High");
  await expect(slider).toHaveAttribute("aria-valuetext", "April");
  await expect(page.getByText("Typical for Central Europe")).toBeVisible();
});

test("without JavaScript the page is complete", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto("/de/");
  await expect(
    page.getByRole("img", { name: /Heute-Bildschirm/ }),
  ).toBeVisible();
  await expect(page.getByRole("slider")).toHaveCount(0);
  await page.close();
});
