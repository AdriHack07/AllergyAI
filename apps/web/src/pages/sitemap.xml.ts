// AAI-043: sitemap for the landing pages, built from the configured site URL.
import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL("https://allergyai.example");
  const url = (lang: string) => new URL(`/${lang}/`, base).href;
  const entries = ["en", "de"]
    .map(
      (lang) => `  <url>
    <loc>${url(lang)}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${url("en")}"/>
    <xhtml:link rel="alternate" hreflang="de" href="${url("de")}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${url("en")}"/>
  </url>`,
    )
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};
