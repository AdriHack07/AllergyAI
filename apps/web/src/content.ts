import de from "./content/de.json" with { type: "json" };
import en from "./content/en.json" with { type: "json" };
import type { Lang } from "./pages-list.js";
import site from "./site.json" with { type: "json" };

export type Content = typeof en;

/** Copy for one language. `{{name}}` becomes the app's name from site.json, so a rename is one edit. */
export function content(lang: Lang): Content {
  const source: Content = lang === "de" ? de : en;
  return JSON.parse(
    JSON.stringify(source).replaceAll("{{name}}", site.name),
  ) as Content;
}

/** Prefixes a site path with the deploy base ("/" or "/AllergyAI/landing"). */
export function withBase(base: string, path: string): string {
  return base.replace(/\/$/, "") + path;
}
