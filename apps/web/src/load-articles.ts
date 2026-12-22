/// <reference types="astro/client" />
import type { MarkdownInstance } from "astro";
import { pairArticles, type ArticleMeta } from "./articles.js";
import { ARTICLES } from "./pages-list.js";

export const articles = pairArticles(
  import.meta.glob<MarkdownInstance<ArticleMeta & Record<string, unknown>>>(
    "./content/articles/*.md",
    { eager: true },
  ),
  ARTICLES,
);
