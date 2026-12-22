#!/usr/bin/env node
// Renders the 1080x1350 post images from the headlines in docs/marketing/posts.
//   pnpm marketing:images          all posts, German
//   PLAYWRIGHT_CHROMIUM overrides the browser binary.
/* global document */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { POSTS_DIR, loadPosts } from "./weekly.mjs";

const ROOT = join(POSTS_DIR, "..");
const FONTS = join(ROOT, "../../node_modules/@expo-google-fonts/fraunces");
const data = (path, type) =>
  `data:${type};base64,${readFileSync(path).toString("base64")}`;
const face = (file, style) =>
  `@font-face{font-family:F;font-style:${style};src:url(${data(join(FONTS, file), "font/ttf")})}`;
const fonts =
  face("600SemiBold/Fraunces_600SemiBold.ttf", "normal") +
  face("600SemiBold_Italic/Fraunces_600SemiBold_Italic.ttf", "italic");

/** Background, text and keyword colour (Clear Bloom, D19). */
const GROUNDS = {
  stone: ["#f3f2ee", "#1c1c1e", "#1e7a52"],
  mint: ["#e1f0e7", "#1c1c1e", "#1e7a52"],
  yellow: ["#f7ebc1", "#1c1c1e", "#1e7a52"],
  green: ["#1b5a3f", "#ffffff", "#f2c94c"],
};

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM,
});
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
for (const post of loadPosts()) {
  const [ground, text, key] = GROUNDS[post.ground];
  const headline = post.headline_de.replace(/\*(.+?)\*/g, "<em>$1</em>");
  const screen = post.screen
    ? `<img src="${data(join(ROOT, "screens", `${post.screen}.jpg`), "image/jpeg")}">`
    : "";
  await page.setContent(`<style>${fonts}
    body{margin:0;width:1080px;height:1350px;overflow:hidden;background:${ground};color:${text};
      font:600 ${screen ? 104 : 168}px/1.06 F;letter-spacing:-.02em;display:flex;flex-direction:column;
      justify-content:${screen ? "flex-start" : "center"}}
    h1{font:inherit;margin:${screen ? "96px 88px 72px" : "0 88px"};text-wrap:balance}
    em{color:${key}}
    img{width:780px;margin:0 auto;border-radius:64px 64px 0 0}
  </style><h1 lang="de">${headline}</h1>${screen}`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Long German words: shrink the headline until it fits.
    const h1 = document.querySelector("h1");
    for (
      let size = 168;
      h1.scrollWidth > h1.clientWidth && size > 60;
      size -= 4
    )
      h1.style.fontSize = `${size}px`;
  });
  await page.screenshot({ path: join(ROOT, "images", `${post.id}.png`) });
}
await browser.close();
