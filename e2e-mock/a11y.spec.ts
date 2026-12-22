import { expect, test, type Page } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

/**
 * AAI-035 accessibility pass on the demo build. Every route of the app gets an axe
 * scan, and the Log and Report screens are checked at 200% zoom for clipped text and
 * sideways scrolling. Routes are listed here on purpose: a new screen needs a line.
 */

async function addSamples(page: Page): Promise<void> {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toBeVisible();
}

async function firstEpisodeId(page: Page): Promise<string> {
  await page.goto("/timeline");
  const item = page.locator('[data-testid^="timeline-item-"]:visible').first();
  const testId = await item.getAttribute("data-testid");
  return (testId ?? "").replace("timeline-item-", "");
}

test("axe: zero serious/critical violations on every route (signed in)", async ({
  page,
}) => {
  await addSamples(page);
  const id = await firstEpisodeId(page);
  expect(id).not.toBe("");
  const routes = [
    "/log",
    "/timeline",
    "/trends",
    "/report",
    "/settings",
    `/episode?id=${id}`,
    `/edit?id=${id}`,
    "/about-analysis",
    "/onboarding",
    "/paywall",
  ];
  for (const route of routes) {
    await test.step(route, async () => {
      await page.goto(route);
      await expectNoSeriousA11yViolations(page);
    });
  }
  await test.step("/report with a report", async () => {
    await page.goto("/report");
    await byTestId(page, "report-create").click();
    await expect(byTestId(page, "report-status")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });
  await test.step("/episode for a deleted id", async () => {
    await page.goto("/episode?id=does-not-exist");
    await expectNoSeriousA11yViolations(page);
  });
});

test("axe: zero serious/critical violations on every route (signed out)", async ({
  page,
}) => {
  await page.goto("/settings");
  await byTestId(page, "sign-out").click();
  for (const route of ["/", "/sign-in", "/about-analysis"]) {
    await test.step(route, async () => {
      await page.goto(route);
      await expectNoSeriousA11yViolations(page);
    });
  }
});

/**
 * Elements whose text is cut off: content wider or taller than a box that hides
 * overflow, or a page that scrolls sideways. Returned as readable descriptions.
 */
async function clippedText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1)
      out.push(`page scrolls sideways (${String(doc.scrollWidth)}px)`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("*"))) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (el.offsetParent === null && style.position !== "fixed") continue;
      if (!el.textContent.trim()) continue;
      const hidesX = style.overflowX !== "visible";
      const hidesY = style.overflowY !== "visible";
      // Scroll containers are fine: their content stays reachable.
      const scrolls = /auto|scroll/;
      const clipsX =
        hidesX &&
        !scrolls.test(style.overflowX) &&
        el.scrollWidth > el.clientWidth + 1;
      const clipsY =
        hidesY &&
        !scrolls.test(style.overflowY) &&
        el.scrollHeight > el.clientHeight + 1;
      if ((clipsX || clipsY) && el.children.length === 0)
        out.push(
          `${el.tagName.toLowerCase()}: "${el.textContent.trim().slice(0, 40)}"`,
        );
    }
    return out;
  });
}

async function zoom200(page: Page): Promise<void> {
  // 200% browser zoom: every CSS pixel doubles, so the layout viewport halves.
  const size = page.viewportSize() ?? { width: 412, height: 915 };
  await page.setViewportSize({
    width: Math.round(size.width / 2),
    height: Math.round(size.height / 2),
  });
  await page.waitForTimeout(300);
}

test("200% zoom: Log and Report have no clipped text or sideways scrolling", async ({
  page,
}) => {
  await addSamples(page);
  await page.goto("/log");
  await expect(byTestId(page, "save-episode")).toBeAttached();
  await zoom200(page);
  expect(await clippedText(page)).toEqual([]);

  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("/report");
  await byTestId(page, "report-create").click();
  await expect(byTestId(page, "report-status")).toBeVisible();
  await zoom200(page);
  expect(await clippedText(page)).toEqual([]);
});

// Regression (AAI-054): the static export prerendered titles at width 0 (17 px).
test("a screen opened directly shows its large title at full size", async ({
  page,
}) => {
  await page.goto("/about-analysis");
  await expect(
    page.getByRole("heading", { name: "About this analysis" }),
  ).toHaveCSS("font-size", "34px");
});
