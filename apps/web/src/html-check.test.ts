import { describe, expect, it } from "vitest";
import { checkPageHtml } from "./html-check.js";

const page = (lang: string, extra = "") =>
  `<!doctype html><html lang="${lang}"><head>
  <link rel="alternate" hreflang="en" href="/en/">
  <link rel="alternate" hreflang="de" href="/de/">
  <link rel="alternate" hreflang="x-default" href="/en/">${extra}</head></html>`;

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
});
