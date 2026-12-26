/**
 * Every page pair of the landing site. The sitemap and scripts/check-build.ts read
 * this list, so a new page only needs one line here.
 */
export type Lang = "en" | "de";
export type PagePaths = Record<Lang, string>;

export const HOME: PagePaths = { en: "/en/", de: "/de/" };
export const FAQ: PagePaths = { en: "/en/faq/", de: "/de/faq/" };

export const GUIDES: PagePaths = { en: "/en/guides/", de: "/de/ratgeber/" };
/** Search articles by id: the text is in content/articles/<id>.<lang>.md. */
export const ARTICLES: Record<string, PagePaths> = {
  "pollen-calendar": {
    en: "/en/guides/when-is-pollen-season-in-austria/",
    de: "/de/ratgeber/wann-fliegen-welche-pollen/",
  },
  "allergy-diary": {
    en: "/en/guides/how-to-keep-an-allergy-diary/",
    de: "/de/ratgeber/allergietagebuch-fuehren/",
  },
};

/** /confirm/ and /unsubscribe/ stay out: they are only reached from emails (AAI-041). */
export const PAGES: readonly PagePaths[] = [
  HOME,
  FAQ,
  GUIDES,
  ...Object.values(ARTICLES),
];
