import type { Locale } from "../i18n";
import config from "./site.json";

export type LegalPage = "privacy" | "imprint";

/**
 * Address of a legal page on the website, in the app's language. Null while `site.json`
 * holds no site: the pages go online only after Adrien approves them. Release blocker,
 * Apple requires the privacy link. The store listing reads the same file.
 */
export function legalUrl(
  page: LegalPage,
  lang: string,
  site: string | null = config.site,
): string | null {
  if (!site) return null;
  const locale: Locale = lang.startsWith("de") ? "de" : "en";
  return `${site.replace(/\/$/, "")}/${locale}/${page}/`;
}
