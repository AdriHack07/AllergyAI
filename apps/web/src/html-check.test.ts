import { describe, expect, it } from "vitest";
import { checkPageHtml } from "./html-check.js";

const page = (lang: string, extra = "") =>
  `<!doctype html><html lang="${lang}"><head>
  <link rel="alternate" hreflang="en" href="/en/">
  <link rel="alternate" hreflang="de" href="/de/">
  <link rel="alternate" hreflang="x-default" href="/en/">${extra}</head>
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
});
