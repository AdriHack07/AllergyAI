import { describe, expect, it } from "vitest";
import {
  checkHomeHtml,
  checkMotion,
  checkPageHtml,
  checkSitemap,
  clientJsBytes,
} from "./html-check.js";

const page = (lang: string, extra = "") =>
  `<!doctype html><html lang="${lang}"><head>
  <link rel="alternate" hreflang="en" href="/en/">
  <link rel="alternate" hreflang="de" href="/de/">
  <link rel="alternate" hreflang="x-default" href="/en/">
  <meta name="description" content="d"><link rel="canonical" href="/en/">
  <meta property="og:title" content="t"><meta property="og:description" content="d">
  <meta property="og:image" content="/og.png">${extra}</head>
  <body><h1>T</h1><a href="#n" data-cta="primary">Go</a><p>112</p></body></html>`;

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
      checkPageHtml(page("en", '<script src="//x.test/a.js"></script>'), "en"),
    ).toHaveLength(1);
    expect(
      checkPageHtml(page("en", '<script src="/_astro/a.js"></script>'), "en"),
    ).toEqual([]);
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

describe("client JS budget (AAI-059)", () => {
  it("adds up inline and linked scripts", () => {
    const random = Array.from({ length: 4000 }, (_, i) => i * 7919).join();
    expect(clientJsBytes("<p></p>", () => "")).toBe(0);
    const inline = clientJsBytes(`<script>${random}</script>`, () => "");
    const linked = clientJsBytes(
      '<script src="/_astro/a.js"></script>',
      () => random,
    );
    expect(inline).toBeGreaterThan(5000);
    expect(linked).toBe(inline);
  });
});

describe("landing v2 checks (AAI-055, AAI-056)", () => {
  it("flags a visible SVG, a missing 112 and an unfilled placeholder", () => {
    expect(
      checkPageHtml(page("en").replace("112", "<svg></svg>{{name}}"), "en"),
    ).toEqual([
      '1 svg without aria-hidden="true"',
      "missing the emergency number 112",
      "unfilled {{placeholder}} in the copy",
    ]);
  });
  it("wants all four worlds and repeated sign-up links on the home page", () => {
    const worlds = ["dawn", "morning", "evening", "night"]
      .map((t) => `<svg data-world="${t}"></svg>`)
      .join("");
    const cta = '<a href="#notify" data-cta="secondary">Go</a>';
    const ok = `${worlds}${cta}${cta}${cta}<section id="notify"></section>`;
    expect(checkHomeHtml(ok)).toEqual([]);
    expect(
      checkHomeHtml(ok.replace(cta, "").replace("night", "noon")),
    ).toHaveLength(2);
    expect(checkHomeHtml("")).toHaveLength(6);
  });
  it("allows animation only behind prefers-reduced-motion: no-preference", () => {
    const frames = "@keyframes a{50%{translate:1px}}";
    const ok = `<style>${frames}@media (prefers-reduced-motion:no-preference){.a{animation:a 1s}}.b{color:red}</style>`;
    expect(checkMotion(ok)).toEqual([]);
    expect(checkMotion("<style>.a{animation:a 1s}</style>")).toHaveLength(1);
  });
});

describe("sitemap and robots check (AAI-043)", () => {
  const site = "https://x.example";
  const pages = [{ en: "/en/", de: "/de/" }];
  const sitemap = `<loc>${site}/en/</loc><loc>${site}/de/</loc>`;
  it("accepts a sitemap with both pages and a robots.txt pointing at it", () => {
    expect(
      checkSitemap(sitemap, `Sitemap: ${site}/sitemap.xml`, site, pages),
    ).toEqual([]);
  });
  it("flags a missing page and a robots.txt without the sitemap", () => {
    expect(
      checkSitemap(`<loc>${site}/en/</loc>`, "User-agent: *", site, pages),
    ).toEqual([
      "sitemap misses /de/",
      "robots.txt does not point at the sitemap",
    ]);
  });
});
