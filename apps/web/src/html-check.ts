import { gzipSync } from "node:zlib";
import type { Lang, PagePaths } from "./pages-list.js";

const count = (html: string, re: RegExp) => html.match(re)?.length ?? 0;

/**
 * AAI-039 checks on built HTML: the page's `lang`, and hreflang links for en, de and
 * x-default; AAI-040: exactly one h1 and one primary CTA (`data-cta="primary"`);
 * AAI-055: every SVG is hidden from screen readers; the emergency number is on every page.
 * Used by scripts/check-build.ts after `astro build` and by unit tests.
 */
export function checkPageHtml(
  html: string,
  lang: Lang,
  expectedCtas = 1,
): string[] {
  const problems: string[] = [];
  const htmlLang = /<html[^>]*\slang="([^"]+)"/i.exec(html)?.[1];
  if (htmlLang !== lang)
    problems.push(`html lang is ${htmlLang ?? "missing"}, expected ${lang}`);
  for (const hl of ["en", "de", "x-default"]) {
    const re = new RegExp(
      `<link[^>]*rel="alternate"[^>]*hreflang="${hl}"[^>]*>`,
      "i",
    );
    if (!re.test(html)) problems.push(`missing hreflang=${hl}`);
  }
  for (const tag of [
    'name="description"',
    'rel="canonical"',
    'property="og:title"',
    'property="og:description"',
    'property="og:image"',
  ])
    if (!html.includes(tag)) problems.push(`missing ${tag}`);
  const h1s = count(html, /<h1\b/gi);
  if (h1s !== 1) problems.push(`expected exactly one h1, found ${String(h1s)}`);
  const ctas = count(html, /data-cta="primary"/g);
  if (ctas !== expectedCtas)
    problems.push(
      `expected exactly ${expectedCtas === 1 ? "one" : "no"} primary CTA, found ${String(ctas)}`,
    );
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi))
    if (/\ssrc="(?!\/[^/])/i.test(tag))
      problems.push(`script from another site: ${tag}`);
  const openSvgs = count(html, /<svg\b(?![^>]*aria-hidden="true")[^>]*>/gi);
  if (openSvgs > 0)
    problems.push(`${String(openSvgs)} svg without aria-hidden="true"`);
  if (!html.includes("112")) problems.push("missing the emergency number 112");
  if (html.includes("{{"))
    problems.push("unfilled {{placeholder}} in the copy");
  return problems;
}

/** AAI-042: a legal page is complete; a draft shows its banner and is noindex, an approved one has no gaps. */
export function checkLegalHtml(
  html: string,
  lang: Lang,
  approved: boolean,
): string[] {
  const problems = checkPageHtml(html, lang, 0);
  const banner = html.includes("data-legal-draft");
  const noindex = /<meta[^>]*name="robots"[^>]*content="noindex"/i.test(html);
  if (!approved && !banner) problems.push("draft banner missing");
  if (!approved && !noindex) problems.push("draft page is not noindex");
  if (approved && (banner || noindex))
    problems.push("approved page is still marked as a draft");
  if (approved && html.includes("<mark"))
    problems.push("approved page has a missing detail");
  return problems;
}

/** AAI-055/056: the home page tells the whole day and repeats the sign-up link. */
export function checkHomeHtml(html: string): string[] {
  const problems: string[] = [];
  for (const time of ["dawn", "morning", "evening", "night"])
    if (!html.includes(`data-world="${time}"`))
      problems.push(`missing the ${time} world`);
  const links = html.match(/<a\b[^>]*data-cta="secondary"[^>]*>/g) ?? [];
  const toNotify = links.filter((a) => a.includes('#notify"')).length;
  if (toNotify < 3)
    problems.push(
      `expected at least 3 secondary CTAs to #notify, found ${String(toNotify)}`,
    );
  if (!html.includes('id="notify"'))
    problems.push("missing the #notify target");
  return problems;
}

/** Removes every `<at-rule> { ... }` block, nested braces included. */
function withoutBlocks(css: string, start: RegExp): string {
  let rest = css;
  for (;;) {
    const m = start.exec(rest);
    if (!m) return rest;
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < rest.length && depth > 0; i++) {
      if (rest[i] === "{") depth++;
      else if (rest[i] === "}") depth--;
    }
    rest = rest.slice(0, m.index) + rest.slice(i);
  }
}

/** AAI-055: nothing moves on its own unless the visitor has no reduced-motion preference. */
export function checkMotion(html: string): string[] {
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((m) => m[1] ?? "")
    .join("\n");
  const always = withoutBlocks(
    withoutBlocks(
      css,
      /@media[^{]*prefers-reduced-motion:\s*no-preference[^{]*\{/i,
    ),
    /@keyframes[^{]*\{/i,
  );
  const bad = always.match(/animation(?:-name)?\s*:\s*[^;}]+/gi) ?? [];
  return bad.map((b) => `animation outside prefers-reduced-motion: ${b}`);
}

/** AAI-059: all client JS of one page together, in bytes after gzip. `load` reads a script by its URL. */
export function clientJsBytes(
  html: string,
  load: (src: string) => string,
): number {
  let code = "";
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = /\ssrc="([^"]+)"/i.exec(m[1] ?? "")?.[1];
    code += src ? load(src) : (m[2] ?? "");
  }
  return code === "" ? 0 : gzipSync(code).length;
}

/** AAI-043: the sitemap lists every landing page and robots.txt points at it. */
export function checkSitemap(
  sitemap: string,
  robots: string,
  site: string,
  pages: readonly PagePaths[],
): string[] {
  const problems: string[] = [];
  for (const path of pages.flatMap((p) => [p.en, p.de]))
    if (!sitemap.includes(`<loc>${site}${path}</loc>`))
      problems.push(`sitemap misses ${path}`);
  if (!robots.includes(`Sitemap: ${site}/sitemap.xml`))
    problems.push("robots.txt does not point at the sitemap");
  return problems;
}
