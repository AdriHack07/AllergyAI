/**
 * AAI-039 checks on built HTML: the page's `lang`, and hreflang links for en, de and
 * x-default. Used by scripts/check-build.ts after `astro build` and by unit tests.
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
  if (/<script\b(?![^>]*type="application\/ld\+json")/i.test(html))
    problems.push("client JS found (none expected by default)");
  return problems;
}
