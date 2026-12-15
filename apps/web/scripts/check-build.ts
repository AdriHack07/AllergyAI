// AAI-039: runs after `astro build`; fails the build if /en/ or /de/ lack lang/hreflang.
import { readFileSync } from "node:fs";
import { checkPageHtml } from "../src/html-check.js";

let failed = false;
for (const lang of ["en", "de"] as const) {
  const html = readFileSync(
    new URL(`../dist/${lang}/index.html`, import.meta.url),
    "utf8",
  );
  const problems = checkPageHtml(html, lang);
  for (const p of problems) process.stderr.write(`/${lang}/: ${p}\n`);
  failed ||= problems.length > 0;
}
if (failed) process.exit(1);
process.stdout.write(
  "web build check ok (/en/, /de/: lang + hreflang, one h1, one CTA, no client JS)\n",
);
