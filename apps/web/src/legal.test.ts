import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkLegalHtml } from "./html-check.js";
import {
  LEGAL_APPROVED,
  LEGAL_PAGES,
  builtLegalPages,
  legalBlocks,
  legalContent,
  type Details,
} from "./legal.js";
import operator from "./operator.json" with { type: "json" };

const filled = Object.fromEntries(
  Object.keys(operator).map((k) => [k, `<${k}>`]),
) as Details;
const text = (body: string, details?: Details) =>
  legalBlocks(body, "en", details)
    .flatMap((b) => b.lines.map((l) => l.map((p) => p.text).join("")))
    .join("\n");

describe("legal pages (AAI-042)", () => {
  it("are left out of normal builds until they are approved", () => {
    expect(builtLegalPages(undefined)).toEqual(
      LEGAL_APPROVED ? [...LEGAL_PAGES] : [],
    );
    expect(builtLegalPages("1")).toEqual([...LEGAL_PAGES]);
  });

  it.each(["en", "de"] as const)("%s: every placeholder is known", (lang) => {
    for (const page of LEGAL_PAGES)
      for (const { body } of Object.values(legalContent(lang)[page].sections))
        expect(JSON.stringify(legalBlocks(body, lang, filled))).not.toMatch(
          /\{\{|"missing":true/,
        );
  });

  it("splits paragraphs and lists, marks gaps and drops what doesn't apply", () => {
    const none = { ...filled, email: null, vat: "" };
    const blocks = legalBlocks(
      "- a\n- b\n\nMail: {{email}}\nVAT: {{vat}}",
      "en",
      none,
    );
    expect(blocks.map((b) => [b.kind, b.lines.length])).toEqual([
      ["list", 2],
      ["text", 1],
    ]);
    expect(blocks[1]?.lines[0]?.[1]).toEqual({
      text: "[email address: still missing]",
      missing: true,
    });
    expect(text("{{operator}}", filled)).toBe("<operator>");
    expect(() => legalBlocks("{{nope}}", "en")).toThrow("nope");
  });

  it("lists a price for every product the app sells", () => {
    const config = readFileSync(
      new URL("../../mobile/src/premium/config.ts", import.meta.url),
      "utf8",
    );
    const products = config.match(/"com\.[\w.]+"/g) ?? [];
    expect(products).toContain('"com.adrihack07.allergyai.report"');
    for (const lang of ["en", "de"] as const) {
      const prices = legalContent(lang)
        .terms.sections.s05.body.split("\n")
        .filter((l) => l.startsWith("- "));
      expect(prices).toHaveLength(products.length);
    }
  });

  it("checks the built page", () => {
    const page = (extra: string) =>
      `<html lang="en"><link rel="canonical"><meta name="description"><meta property="og:title"><meta property="og:description"><meta property="og:image">${["en", "de", "x-default"].map((l) => `<link rel="alternate" hreflang="${l}">`).join("")}<h1>x</h1>112${extra}`;
    const draft = '<meta name="robots" content="noindex"><p data-legal-draft>';
    expect(checkLegalHtml(page(draft), "en", false)).toEqual([]);
    expect(checkLegalHtml(page(""), "en", false)).toHaveLength(2);
    expect(checkLegalHtml(page(""), "en", true)).toEqual([]);
    expect(checkLegalHtml(page(`${draft}<mark>`), "en", true)).toHaveLength(2);
  });
});
