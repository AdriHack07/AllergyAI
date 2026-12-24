import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SIGNUP_URL } from "./playwright.config.js";

/** Opens the build with the form on; the endpoint answers with `status` and its requests are collected. */
async function open(page: Page, path: string, status: number) {
  const bodies: unknown[] = [];
  await page.route("https://list.test/**", async (route) => {
    if (route.request().method() === "POST")
      bodies.push(route.request().postDataJSON());
    await route.fulfill({
      status,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "content-type",
      },
      json: { ok: status === 202 },
    });
  });
  await page.goto(`${SIGNUP_URL}${path}`);
  return bodies;
}

test("sign-up sends the agreed request and says to check the inbox", async ({
  page,
}) => {
  const bodies = await open(page, "/de/", 202);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(
    page.getByRole("link", { name: "Datenschutzerklärung" }),
  ).toHaveAttribute("href", "/de/privacy/");
  const button = page.getByRole("button", { name: "Anmelden" });
  const box = await button.boundingBox();
  const band = await page.locator(".closing").boundingBox();
  if (!box || !band) throw new Error("form or band not rendered");
  expect(box.x + box.width).toBeLessThan(band.x + band.width - 16);
  await page.getByLabel("Deine E-Mail-Adresse").fill("anna@example.com");
  await button.click();
  expect(bodies).toEqual([]); // no consent, nothing sent
  await page.getByRole("checkbox").check();
  await button.click();
  await expect(page.getByText("Fast geschafft.")).toBeVisible();
  expect(bodies).toEqual([
    {
      action: "signup",
      email: "anna@example.com",
      locale: "de",
      consent: true,
      website: "",
    },
  ]);
});

for (const [status, message] of [
  [400, "Please check your email address"],
  [429, "That was a lot of tries"],
  [503, "try again later"],
] as const)
  test(`sign-up explains a ${String(status)}`, async ({ page }) => {
    await open(page, "/en/", status);
    await page.getByLabel("Your email address").fill("anna@example.com");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Sign me up" }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByLabel("Your email address")).toHaveValue(
      "anna@example.com",
    );
  });
