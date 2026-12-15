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
  const h1s = html.match(/<h1\b/gi)?.length ?? 0;
  if (h1s !== 1) problems.push(`expected exactly one h1, found ${String(h1s)}`);
  const ctas = html.match(/data-cta="primary"/g)?.length ?? 0;
  if (ctas !== 1)
    problems.push(`expected exactly one primary CTA, found ${String(ctas)}`);
  if (/<script\b(?![^>]*type="application\/ld\+json")/i.test(html))
    problems.push("client JS found (none expected by default)");
  return problems;
}
