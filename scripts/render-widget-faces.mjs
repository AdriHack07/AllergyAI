/**
 * Renders the four faces as PNG files for the iPhone widget, which can't draw SVG.
 * The shapes and colours are those of components/Face.tsx and theme/tokens.ts; run this
 * again after changing them: node scripts/render-widget-faces.mjs
 */
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const app = new URL("../apps/mobile/", import.meta.url);
const read = (path) => readFileSync(new URL(path, app), "utf8");
const face = read("src/components/Face.tsx");
const tokens = read("src/theme/tokens.ts");

const lines = [...face.matchAll(/^ {2}(\d): "(M[^"]+)"/gm)].map((m) => m[2]);
const tears = /TEARS =\s*"([^"]+)"/.exec(face)?.[1];
const tear = /tear: "([^"]+)"/.exec(tokens)?.[1];
const palette = (name) =>
  [
    ...tokens
      .split(`export const ${name}: SeverityScale = [`)[1]
      .split("];")[0]
      .matchAll(/fill: "([^"]+)", text: "([^"]+)"/g),
  ].map((m) => ({ fill: m[1], text: m[2] }));
const schemes = {
  light: palette("lightSeverity"),
  dark: palette("darkSeverity"),
};
const dots = { 1: [17, 31, 20, 2.2], 2: [16, 32, 23, 1.9] };
if (lines.length !== 4 || !tears || !tear) throw new Error("Face.tsx changed");

const SIZE = 240;
const out = new URL("assets/faces/", app);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
for (const [scheme, colors] of Object.entries(schemes)) {
  for (const [level, { fill, text }] of colors.entries()) {
    const eyes = dots[level];
    await page.setContent(
      `<style>body{margin:0}</style><svg width="${SIZE}" height="${SIZE}" viewBox="0 0 48 48" fill="none" style="display:block">
        <circle cx="24" cy="24" r="24" fill="${fill}"/>
        <path d="${lines[level]}" stroke="${text}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        ${eyes ? `<circle cx="${eyes[0]}" cy="${eyes[2]}" r="${eyes[3]}" fill="${text}"/><circle cx="${eyes[1]}" cy="${eyes[2]}" r="${eyes[3]}" fill="${text}"/>` : ""}
        ${level === 3 ? `<path d="${tears}" fill="${tear}"/>` : ""}
      </svg>`,
    );
    await page.screenshot({
      path: fileURLToPath(new URL(`${scheme}-${level}.png`, out)),
      omitBackground: true,
    });
  }
}
await browser.close();
