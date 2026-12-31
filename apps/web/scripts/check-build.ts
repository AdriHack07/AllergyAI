// AAI-039/040/043/055: runs after `astro build`; fails the build if a page, the sitemap or robots.txt misses something required.
import { existsSync, readFileSync } from "node:fs";
import {
  checkHomeHtml,
  checkLegalHtml,
  checkMotion,
  checkPageHtml,
  checkSitemap,
  clientJsBytes,
} from "../src/html-check.js";
import {
  LEGAL_APPROVED,
  LEGAL_PAGES,
  builtLegalPages,
  legalPaths,
} from "../src/legal.js";
import { HOME, PAGES, type Lang } from "../src/pages-list.js";
import site from "../src/site.json" with { type: "json" };

const dist = (f: string) =>
  readFileSync(new URL(`../dist/${f}`, import.meta.url), "utf8");

/** A built script together with the chunks it imports. */
function script(src: string): string {
  const code = dist(`_astro/${src.slice(src.lastIndexOf("/") + 1)}`);
  const imports = [
    ...code.matchAll(/(?:from|import)\s*["'`](\.\/[^"'`]+)["'`]/g),
  ];
  return code + imports.map((m) => script(m[1] ?? "")).join("");
}

/** DECISIONS D21: 25 KB of client JS per page, gzipped. */
const JS_BUDGET = 25 * 1024;
let largestJs = 0;
const problems: string[] = [];
const langs: readonly Lang[] = ["en", "de"];
for (const page of PAGES)
  for (const lang of langs) {
    const path = page[lang];
    const html = dist(`${path.slice(1)}index.html`);
    const found = [...checkPageHtml(html, lang), ...checkMotion(html)];

    const js = clientJsBytes(html, (src) => script(src));
    largestJs = Math.max(largestJs, js);
    if (js > JS_BUDGET)
      found.push(`client JS is ${String(js)} bytes gzipped, over the budget`);
    if (path === HOME[lang]) found.push(...checkHomeHtml(html));
    problems.push(...found.map((p) => `${path}: ${p}`));
  }
// AAI-042: drafts must not reach the published site, only a build made with LEGAL_PREVIEW=1.
const built = builtLegalPages(process.env.LEGAL_PREVIEW);
for (const page of LEGAL_PAGES)
  for (const lang of langs) {
    const path = legalPaths(page)[lang];
    const file = `${path.slice(1)}index.html`;
    if (built.includes(page))
      problems.push(
        ...checkLegalHtml(dist(file), lang, LEGAL_APPROVED).map(
          (p) => `${path}: ${p}`,
        ),
      );
    else if (existsSync(new URL(`../dist/${file}`, import.meta.url)))
      problems.push(`${path}: a legal draft is in the build`);
  }
problems.push(
  ...checkSitemap(dist("sitemap.xml"), dist("robots.txt"), site.url, PAGES),
);
if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write(
  `web build check ok (${String(PAGES.length * 2)} pages: lang + hreflang, one h1, one CTA, OG tags, hidden SVGs, reduced motion, at most ${String(largestJs)} bytes of client JS; sitemap + robots; legal pages: ${built.length === 0 ? "left out, drafts" : LEGAL_APPROVED ? "approved" : "draft preview"})\n`,
);
