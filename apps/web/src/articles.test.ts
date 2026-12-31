import { describe, expect, it } from "vitest";
import { pairArticles, slugOf } from "./articles.js";

const page = (title: string) => ({
  frontmatter: { title, description: "d" },
  Content: null,
});
const addresses = { a: { en: "/en/guides/one/", de: "/de/ratgeber/eins/" } };
const both = { "./x/a.de.md": page("Eins"), "./x/a.en.md": page("One") };

describe("pairArticles", () => {
  it("joins each text with its address", () => {
    const list = pairArticles(both, addresses);
    expect(list.map((a) => [a.meta.title, slugOf(a, a.lang)])).toEqual([
      ["One", "one"],
      ["Eins", "eins"],
    ]);
  });
  it("fails the build on a missing translation or an unlisted file", () => {
    expect(() =>
      pairArticles({ "./x/a.de.md": page("Eins") }, addresses),
    ).toThrow("article a has no en version");
    expect(() =>
      pairArticles({ ...both, "./x/b.de.md": page("Zwei") }, addresses),
    ).toThrow("no address");
  });
});
