import de from "./content/legal/de.json" with { type: "json" };
import en from "./content/legal/en.json" with { type: "json" };
import operator from "./operator.json" with { type: "json" };
import type { Lang, PagePaths } from "./pages-list.js";
import site from "./site.json" with { type: "json" };

/**
 * AAI-042: the legal pages are drafts until Adrien signs them off after the legal review.
 * While this is false, no build contains them, unless LEGAL_PREVIEW=1 is set to look at them
 * locally; then they carry a draft banner and noindex. `scripts/check-legal-flag.mjs` (CI) fails
 * when it is true on a pull request without the `legal-approved` label, or while a detail in
 * operator.json is still null.
 */
export const LEGAL_APPROVED: boolean = false;

export const LEGAL_PAGES = ["privacy", "terms", "imprint"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

/** These addresses go into App Store Connect and the app, so they must not change after release. */
export const legalPaths = (page: LegalPage): PagePaths => ({
  en: `/en/${page}/`,
  de: `/de/${page}/`,
});

/** The pages this build contains: none while they are drafts, unless previewed. */
export function builtLegalPages(preview: string | undefined): LegalPage[] {
  return LEGAL_APPROVED || preview === "1" ? [...LEGAL_PAGES] : [];
}

export const legalContent = (lang: Lang) => (lang === "de" ? de : en);

type Field = keyof typeof operator;
/** One operator detail; `""` means it doesn't apply, null that it is still missing. */
export type Details = Record<Field, string | null>;

/** A piece of a line: plain text, or the name of a detail that is still missing. */
export type Piece = { text: string; missing: boolean };
export type Block =
  { kind: "text"; lines: Piece[][] } | { kind: "list"; lines: Piece[][] };

function pieces(line: string, details: Details, lang: Lang): Piece[] {
  const { fields, missing } = legalContent(lang);
  return line
    .split(/(\{\{\w+\}\})/)
    .filter((part) => part !== "")
    .map((part) => {
      const key = /^\{\{(\w+)\}\}$/.exec(part)?.[1];
      if (key === undefined) return { text: part, missing: false };
      if (key === "name") return { text: site.name, missing: false };
      if (!(key in details)) throw new Error(`unknown legal detail ${key}`);
      const value = details[key as Field];
      return value === null
        ? { text: `[${fields[key as Field]}: ${missing}]`, missing: true }
        : { text: value, missing: false };
    });
}

/**
 * Turns a section's text into blocks: a blank line starts a new block, a block of "- " lines is
 * a list. A line whose detail is "" (for example no VAT number) is left out.
 */
export function legalBlocks(
  body: string,
  lang: Lang,
  details: Details = operator,
): Block[] {
  return body.split("\n\n").map((block) => {
    const lines = block
      .split("\n")
      .filter(
        (line) =>
          !Object.entries(details).some(
            ([key, value]) => value === "" && line.includes(`{{${key}}}`),
          ),
      );
    const list = lines.every((l) => l.startsWith("- "));
    return {
      kind: list ? "list" : "text",
      lines: lines.map((l) => pieces(list ? l.slice(2) : l, details, lang)),
    };
  });
}

/** Fills {{name}} in titles and descriptions. */
export const legalText = (text: string) =>
  text.replaceAll("{{name}}", site.name);
