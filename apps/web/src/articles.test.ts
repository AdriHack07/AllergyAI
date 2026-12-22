import { describe, expect, it } from "vitest";
import { pairArticles } from "./articles.js";

const page = (slug: string) => ({
  frontmatter: { title: slug, slug, description: "d" },
  Content: null,
});

describe("pairArticles", () => {
  it("gives every article its address in both languages", () => {
    const list = pairArticles({
      "./content/articles/a-b.de.md": page("eins"),
      "./content/articles/a-b.en.md": page("one"),
    });
    expect(list.map((a) => [a.lang, a.paths])).toEqual([
      ["de", { en: "/en/guides/one/", de: "/de/ratgeber/eins/" }],
      ["en", { en: "/en/guides/one/", de: "/de/ratgeber/eins/" }],
    ]);
  });
  it("fails the build when a translation is missing", () => {
    expect(() => pairArticles({ "a.de.md": page("eins") })).toThrow(
      "article a has no en version",
    );
  });
});
