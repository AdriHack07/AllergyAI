/**
 * AAI-039 checks on built HTML: the page's `lang`, and hreflang links for en, de and
 * x-default; AAI-040: exactly one h1 and one primary CTA (`data-cta="primary"`). Used by scripts/check-build.ts after `astro build` and by unit tests.
 */
export function checkPageHtml(html: string, lang: "en" | "de"): string[] {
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
  const h1s = html.match(/<h1\b/gi)?.length ?? 0;
  if (h1s !== 1) problems.push(`expected exactly one h1, found ${String(h1s)}`);
  const ctas = html.match(/data-cta="primary"/g)?.length ?? 0;
  if (ctas !== 1)
    problems.push(`expected exactly one primary CTA, found ${String(ctas)}`);
  if (/<script\b(?![^>]*type="application\/ld\+json")/i.test(html))
    problems.push("client JS found (none expected by default)");
  return problems;
}

/** AAI-043: the sitemap lists every landing page and robots.txt points at it. */
export function checkSitemap(
  sitemap: string,
  robots: string,
  site: string,
): string[] {
  const problems: string[] = [];
  for (const lang of ["en", "de"])
    if (!sitemap.includes(`<loc>${site}/${lang}/</loc>`))
      problems.push(`sitemap misses /${lang}/`);
  if (!robots.includes(`Sitemap: ${site}/sitemap.xml`))
    problems.push("robots.txt does not point at the sitemap");
  return problems;
}

/**
 * AAI-042: a built legal page has the right lang, exactly one h1, and, while the drafts
 * are not approved, the visible draft banner and a noindex tag.
 */
export function checkLegalHtml(
  html: string,
  lang: "en" | "de",
  approved: boolean,
): string[] {
  const problems: string[] = [];
  const htmlLang = /<html[^>]*\slang="([^"]+)"/i.exec(html)?.[1];
  if (htmlLang !== lang)
    problems.push(`html lang is ${htmlLang ?? "missing"}, expected ${lang}`);
  const h1s = html.match(/<h1\b/gi)?.length ?? 0;
  if (h1s !== 1) problems.push(`expected exactly one h1, found ${String(h1s)}`);
  const banner = html.includes("data-legal-draft");
  const noindex = /<meta[^>]*name="robots"[^>]*content="noindex"/i.test(html);
  if (!approved && !banner) problems.push("draft banner missing");
  if (!approved && !noindex) problems.push("draft page is not noindex");
  if (approved && banner) problems.push("draft banner shown on approved page");
  return problems;
}

/** AAI-042: the home page links to every legal page in its language. */
export function checkLegalLinks(
  html: string,
  lang: "en" | "de",
  pages: readonly string[],
): string[] {
  return pages
    .filter((p) => !html.includes(`href="/${lang}/${p}/"`))
    .map((p) => `home page does not link to /${lang}/${p}/`);
}
