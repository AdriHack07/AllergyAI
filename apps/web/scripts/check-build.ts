// AAI-039/040/043: runs after `astro build`; fails the build if the pages, sitemap or robots.txt miss required tags.
import { readFileSync } from "node:fs";
import {
  checkLegalHtml,
  checkLegalLinks,
  checkPageHtml,
  checkSitemap,
} from "../src/html-check.js";
import { LEGAL_APPROVED, LEGAL_PAGES } from "../src/legal.js";

let failed = false;
for (const lang of ["en", "de"] as const) {
  const html = readFileSync(
    new URL(`../dist/${lang}/index.html`, import.meta.url),
    "utf8",
  );
  const problems = [
    ...checkPageHtml(html, lang),
    ...checkLegalLinks(html, lang, LEGAL_PAGES),
  ];
  for (const p of problems) process.stderr.write(`/${lang}/: ${p}\n`);
  failed ||= problems.length > 0;
}
for (const lang of ["en", "de"] as const)
  for (const page of LEGAL_PAGES) {
    const html = readFileSync(
      new URL(`../dist/${lang}/${page}/index.html`, import.meta.url),
      "utf8",
    );
    const problems = checkLegalHtml(html, lang, LEGAL_APPROVED);
    for (const p of problems) process.stderr.write(`/${lang}/${page}/: ${p}\n`);
    failed ||= problems.length > 0;
  }
const dist = (f: string) =>
  readFileSync(new URL(`../dist/${f}`, import.meta.url), "utf8");
const siteProblems = checkSitemap(
  dist("sitemap.xml"),
  dist("robots.txt"),
  "https://allergyai.example",
);
for (const p of siteProblems) process.stderr.write(`${p}\n`);
failed ||= siteProblems.length > 0;
if (failed) process.exit(1);
process.stdout.write(
  "web build check ok (/en/, /de/: lang + hreflang, one h1, one CTA, OG tags, no client JS, legal links; legal pages: lang, one h1, draft banner + noindex; sitemap + robots)\n",
);
