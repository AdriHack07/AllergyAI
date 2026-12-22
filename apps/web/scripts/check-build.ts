// AAI-039/040/043/055: runs after `astro build`; fails the build if a page, the sitemap or robots.txt misses something required.
import { readFileSync } from "node:fs";
import {
  checkHomeHtml,
  checkMotion,
  checkPageHtml,
  checkSitemap,
} from "../src/html-check.js";
import { HOME, PAGES, type Lang } from "../src/pages-list.js";
import site from "../src/site.json" with { type: "json" };

const dist = (f: string) =>
  readFileSync(new URL(`../dist/${f}`, import.meta.url), "utf8");

const problems: string[] = [];
const langs: readonly Lang[] = ["en", "de"];
for (const page of PAGES)
  for (const lang of langs) {
    const path = page[lang];
    const html = dist(`${path.slice(1)}index.html`);
    const found = [...checkPageHtml(html, lang), ...checkMotion(html)];
    if (path === HOME[lang]) found.push(...checkHomeHtml(html));
    problems.push(...found.map((p) => `${path}: ${p}`));
  }
problems.push(
  ...checkSitemap(dist("sitemap.xml"), dist("robots.txt"), site.url, PAGES),
);
if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(
  `web build check ok (${String(PAGES.length * 2)} pages: lang + hreflang, one h1, one CTA, OG tags, hidden SVGs, reduced motion, no client JS; sitemap + robots)\n`,
);
