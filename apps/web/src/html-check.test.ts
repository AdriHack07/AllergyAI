import { describe, expect, it } from "vitest";
import {
  checkPageHtml,
  checkSitemap,
  checkLegalHtml,
  checkLegalLinks,
} from "./html-check.js";

const page = (lang: string, extra = "") =>
  `<!doctype html><html lang="${lang}"><head>
  <link rel="alternate" hreflang="en" href="/en/">
  <link rel="alternate" hreflang="de" href="/de/">
  <link rel="alternate" hreflang="x-default" href="/en/">
  <meta name="description" content="d"><link rel="canonical" href="/en/">
  <meta property="og:title" content="t"><meta property="og:description" content="d">
  <meta property="og:image" content="/og.png">${extra}</head>
  <body><h1>T</h1><a href="#n" data-cta="primary">Go</a></body></html>`;

describe("built landing HTML check (AAI-039)", () => {
  it("accepts a page with the right lang and all hreflang links", () => {
    expect(checkPageHtml(page("de"), "de")).toEqual([]);
  });
  it("flags a wrong lang, a missing hreflang and client JS", () => {
    expect(checkPageHtml(page("en"), "de")).toEqual([
      "html lang is en, expected de",
    ]);
    expect(
      checkPageHtml(page("en").replace(/.*x-default.*\n?/, ""), "en"),
    ).toContain("missing hreflang=x-default");
    expect(
      checkPageHtml(page("en", "<script src=/a.js></script>"), "en"),
    ).toContain("client JS found (none expected by default)");
  });

  it("needs exactly one h1 and one primary CTA (AAI-040)", () => {
    const two = page("en").replace("</body>", "<h1>Again</h1></body>");
    expect(checkPageHtml(two, "en")).toContain(
      "expected exactly one h1, found 2",
    );
    const none = page("en").replace(' data-cta="primary"', "");
    expect(checkPageHtml(none, "en")).toContain(
      "expected exactly one primary CTA, found 0",
    );
  });

  it("needs description, canonical and Open Graph tags (AAI-043)", () => {
    const noOg = page("en").replace(/<meta property="og:image"[^>]*>/, "");
    expect(checkPageHtml(noOg, "en")).toEqual(['missing property="og:image"']);
  });
});

describe("sitemap and robots check (AAI-043)", () => {
  const site = "https://x.example";
  const sitemap = `<loc>${site}/en/</loc><loc>${site}/de/</loc>`;
  it("accepts a sitemap with both pages and a robots.txt pointing at it", () => {
    expect(checkSitemap(sitemap, `Sitemap: ${site}/sitemap.xml`, site)).toEqual(
      [],
    );
  });
  it("flags a missing page and a robots.txt without the sitemap", () => {
    expect(
      checkSitemap(`<loc>${site}/en/</loc>`, "User-agent: *", site),
    ).toEqual([
      "sitemap misses /de/",
      "robots.txt does not point at the sitemap",
    ]);
  });
});

describe("legal pages check (AAI-042)", () => {
  const page = (body: string) =>
    `<html lang="en"><head>${body}</head><body><h1>Privacy</h1></body></html>`;
  const draft = page(
    '<meta name="robots" content="noindex" /><p data-legal-draft>DRAFT</p>',
  );

  it("accepts a draft with banner and noindex", () => {
    expect(checkLegalHtml(draft, "en", false)).toEqual([]);
  });

  it("flags a draft without banner or noindex", () => {
    expect(checkLegalHtml(page(""), "en", false)).toEqual([
      "draft banner missing",
      "draft page is not noindex",
    ]);
  });

  it("flags the banner on an approved page", () => {
    expect(checkLegalHtml(draft, "en", true)).toEqual([
      "draft banner shown on approved page",
    ]);
  });

  it("checks that the home page links every legal page", () => {
    expect(
      checkLegalLinks('<a href="/de/privacy/">x</a>', "de", [
        "privacy",
        "terms",
      ]),
    ).toEqual(["home page does not link to /de/terms/"]);
  });
});
