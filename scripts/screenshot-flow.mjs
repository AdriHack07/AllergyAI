// Flow v2 visual QA (docs/design/FLOW-V2.md): walks logging, History and Analysis on a small phone
// (390×664), light and dark, saves screenshots to docs/screenshots/flow-v2/ and scans
// each state with axe (exit 1 on a serious or critical violation). Needs a preview:
//   pnpm grind:build && PORT=4173 pnpm grind:start
//   node scripts/screenshot-flow.mjs
// PLAYWRIGHT_CHROMIUM overrides the browser binary.
/* global document, getComputedStyle */
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const OUT = "docs/screenshots/flow-v2";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM,
});

async function walk(colorScheme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 664 },
    hasTouch: true,
    isMobile: true,
    baseURL: BASE,
    colorScheme,
    locale: "en-GB",
    timezoneId: "Europe/Vienna",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let failures = 0;
  const id = (testId) =>
    page.locator(`[data-testid="${testId}"]:visible`).last();
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${name}-${colorScheme}.png` });
    const extra = await page.evaluate(() =>
      Math.max(
        0,
        ...Array.from(document.querySelectorAll("*"))
          .filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY))
          .map((el) => el.scrollHeight - el.clientHeight),
      ),
    );
    const { violations } = await new AxeBuilder({ page }).analyze();
    const bad = violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    failures += bad.length;
    console.log(
      `${name} ${colorScheme}: axe ${bad.map((v) => `${v.id} ${v.nodes[0]?.target}`).join(", ") || "ok"}, scrolls ${extra}`,
    );
  };

  await page.goto("/log");
  await id("consent-health_data").click();
  await id("consent-ai_processing").click();
  await id("consent-continue").click();
  await id("place-search").waitFor();
  await shot("setup-home");
  await id("setup-skip").click();
  await id("setup-remind").waitFor();
  await shot("setup-reminder");
  await id("setup-skip").click();
  await id("face-0").waitFor();
  await shot("today");
  await id("face-3").tap();
  await id("ask-help").waitFor();
  await shot("popup-awful");
  await id("sheet-close").tap();
  await id("face-2").tap();
  await shot("popup");
  await id("symptom-sneezing").tap();
  await shot("popup-saved");
  await id("add-location").tap();
  await shot("popup-location");
  await id("part-done").tap();
  await id("add-time").tap();
  await shot("popup-time");
  await id("part-done").tap();
  await id("symptom-other").tap();
  await shot("popup-other");
  await id("symptom-throat_swelling").tap();
  await shot("popup-emergency");
  await id("symptom-other").tap();
  await id("symptom-throat_swelling").tap();
  await id("sheet-close").tap();
  await id("ongoing").waitFor();
  await shot("today-ongoing");
  await id("ongoing-end").tap();
  await id("face-0").tap();
  await shot("today-fine");

  // Sample entries, then History and Analysis without and with Premium.
  await page.goto("/settings");
  await id("add-samples").click();
  await id("samples-result").waitFor();
  await shot("profile");
  await id("open-allergies").tap();
  await id("allergy-pollen.birch").tap();
  await shot("profile-allergies");
  await page.goto("/settings");
  const episode = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("allergyai.demo.v1.episodes") ?? "[]")[3]
        ?.id,
  );
  await page.goto(`/timeline?episode=${episode}`);
  await id("context-card").waitFor();
  await shot("history");
  await page.goto("/trends");
  await id("premium-locked").waitFor();
  await shot("analysis-free");
  await id("premium-open").tap();
  await id("paywall-buy").tap();
  await page.goto("/trends");
  await id("factor-pollen.birch").waitFor();
  await shot("analysis-premium");
  // The data-source line sits at the end of the page, below the fold.
  const source = async (name) => {
    await id("context-attribution").scrollIntoViewIfNeeded();
    await shot(name);
  };
  await source("analysis-premium-source");
  await id("factor-pollen.birch").tap();
  await id("trigger-band").waitFor();
  await shot("trigger");
  await source("trigger-source");
  await page.goto("/report");
  await id("report-create").tap();
  await source("report-source");

  if (errors.length > 0) console.log("page errors:", errors);
  await context.close();
  return failures + errors.length;
}

const results = await Promise.all(["light", "dark"].map(walk));
await browser.close();
process.exit(results.some((n) => n > 0) ? 1 : 0);
