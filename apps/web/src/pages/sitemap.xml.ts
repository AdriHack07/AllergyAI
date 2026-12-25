// AAI-043: sitemap for the landing pages, built from the page list and the configured site URL.
import type { APIRoute } from "astro";
import { LEGAL_APPROVED, LEGAL_PAGES, legalPaths } from "../legal.js";
import { PAGES } from "../pages-list.js";
import site from "../site.json" with { type: "json" };

const url = (path: string) => new URL(path, site.url).href;

export const GET: APIRoute = () => {
  const legal = LEGAL_APPROVED ? LEGAL_PAGES.map(legalPaths) : [];
  const entries = [...PAGES, ...legal]
    .flatMap((p) =>
      [p.en, p.de].map(
        (path) => `  <url>
    <loc>${url(path)}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${url(p.en)}"/>
    <xhtml:link rel="alternate" hreflang="de" href="${url(p.de)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${url(p.en)}"/>
  </url>`,
      ),
    )
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
};
