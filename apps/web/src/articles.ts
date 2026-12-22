/** Search articles (docs/marketing/README.md). One Markdown file per article and language. */
export type Lang = "en" | "de";

export const ARTICLES_ROOT: Record<Lang, string> = {
  en: "/en/guides/",
  de: "/de/ratgeber/",
};

export interface ArticleMeta {
  title: string;
  slug: string;
  description: string;
}
export interface Article<Body = unknown> {
  id: string;
  lang: Lang;
  meta: ArticleMeta;
  paths: Record<Lang, string>;
  Content: Body;
}

/** Pairs `<id>.<lang>.md` modules, so each article knows its address in both languages. */
export function pairArticles<Body>(
  modules: Record<string, { frontmatter: ArticleMeta; Content: Body }>,
): Article<Body>[] {
  const entries = Object.entries(modules).map(([file, module]) => {
    const match = /([\w-]+)\.(en|de)\.md$/.exec(file);
    if (!match?.[1]) throw new Error(`unexpected article file name: ${file}`);
    return { id: match[1], lang: match[2] as Lang, module };
  });
  const path = (id: string, lang: Lang): string => {
    const entry = entries.find((e) => e.id === id && e.lang === lang);
    if (!entry) throw new Error(`article ${id} has no ${lang} version`);
    return `${ARTICLES_ROOT[lang]}${entry.module.frontmatter.slug}/`;
  };
  return entries.map(({ id, lang, module }) => ({
    id,
    lang,
    meta: module.frontmatter,
    paths: { en: path(id, "en"), de: path(id, "de") },
    Content: module.Content,
  }));
}
