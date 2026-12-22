/**
 * Every page pair of the landing site. The sitemap and scripts/check-build.ts read
 * this list, so a new page only needs one line here.
 */
export type Lang = "en" | "de";
export type PagePaths = Record<Lang, string>;

export const HOME: PagePaths = { en: "/en/", de: "/de/" };
export const FAQ: PagePaths = { en: "/en/faq/", de: "/de/faq/" };

export const PAGES: readonly PagePaths[] = [HOME, FAQ];
