// Renders public/og.png (1200x630) from the hero of a built page:
//   node scripts/og-image.mjs http://127.0.0.1:4173/en/
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  reducedMotion: "reduce",
});
await page.goto(process.argv[2] ?? "http://127.0.0.1:4173/en/");
await page.addStyleTag({
  content: `.site-header nav,.actions,.status,.caption,.guide,.example{display:none!important}
    .site-header{padding-block:28px 0!important}
    .hero{padding-top:0!important;margin-top:-20px}.hero .stage{margin-top:-20px}`,
});
await page.screenshot({ path: "public/og.png" });
await browser.close();
