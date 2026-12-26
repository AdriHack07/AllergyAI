/** Search articles (docs/marketing/README.md). One Markdown file per article and language. */
import type { Lang, PagePaths } from "./pages-list.js";

export interface ArticleMeta {
  title: string;
  description: string;
}
export interface Article<Body = unknown> {
  lang: Lang;
  meta: ArticleMeta;
  paths: PagePaths;
  Content: Body;
}

/** Joins the `<id>.<lang>.md` modules with the addresses in pages-list.ts; both must match. */
export function pairArticles<Body>(
  modules: Record<string, { frontmatter: ArticleMeta; Content: Body }>,
  addresses: Record<string, PagePaths>,
): Article<Body>[] {
  const files = Object.keys(modules).length;
  const articles = Object.entries(addresses).flatMap(([id, paths]) =>
    (["en", "de"] as const).map((lang) => {
      const module = Object.entries(modules).find(([file]) =>
        file.endsWith(`/${id}.${lang}.md`),
      )?.[1];
      if (!module) throw new Error(`article ${id} has no ${lang} version`);
      return {
        lang,
        meta: module.frontmatter,
        paths,
        Content: module.Content,
      };
    }),
  );
  if (articles.length !== files)
    throw new Error("an article file has no address in pages-list.ts");
  return articles;
}

/** Last part of an article's address, for the [slug] routes. */
export const slugOf = (article: Article, lang: Lang): string =>
  article.paths[lang].split("/").at(-2) ?? "";
