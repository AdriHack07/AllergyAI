import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as script from "../marketing/weekly.mjs";

interface Post {
  id: string;
  from: string;
  until: string;
  pollen?: string;
  de: string;
  en: string;
}
const api = script as {
  loadPosts: () => Post[];
  issueTitle: (post: Post, year: string) => string;
  pickPost: (
    posts: Post[],
    date: string,
    pollen: Record<string, number>,
    used: string[],
  ) => Post | null;
  issueBody: (
    post: Post,
    settings: { name: string; link: string },
    repo: string,
  ) => string;
  fetchPollen: (fetcher: unknown) => Promise<Record<string, number>>;
};
const posts = api.loadPosts();

describe("weekly marketing post", () => {
  it("sends each post once over a season of Mondays", () => {
    const used: string[] = [];
    const order: string[] = [];
    const day = new Date("2027-01-11T00:00:00Z");
    for (let week = 0; week < 26; week++) {
      const date = day.toISOString().slice(0, 10);
      const inAir = (from: string, until: string) =>
        date.slice(5) >= from && date.slice(5) <= until ? 50 : 0;
      const post = api.pickPost(
        posts,
        date,
        {
          alder_pollen: inAir("02-13", "03-20"),
          birch_pollen: inAir("03-28", "04-30"),
          grass_pollen: inAir("05-05", "07-01"),
        },
        used,
      );
      if (post) {
        used.push(api.issueTitle(post, "2027"));
        order.push(post.id);
      }
      day.setUTCDate(day.getUTCDate() + 7);
    }
    expect([...order].sort()).toEqual(posts.map((p) => p.id));
    expect(order.slice(0, 3)).toEqual([
      "01-hello",
      "02-five-seconds",
      "03-hazel",
    ]);
  });

  it("holds a pollen post back until the forecast shows that pollen", () => {
    const birch = posts.filter((p) => p.id === "10-birch");
    expect(api.pickPost(birch, "2027-03-29", {}, [])).toBeNull();
    expect(
      api.pickPost(birch, "2027-03-29", { birch_pollen: 9 }, []),
    ).toBeNull();
    expect(
      api.pickPost(birch, "2027-03-29", { birch_pollen: 10 }, [])?.id,
    ).toBe("10-birch");
  });

  it("fills in the name and link everywhere", () => {
    for (const post of posts) {
      const body = api.issueBody(
        post,
        { name: "Demo", link: "https://example.org" },
        "o/r",
      );
      expect(body).not.toContain("{{");
    }
  });

  it("reads the forecast peak, and treats a failed request as no data", async () => {
    const ok = () =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({ hourly: { birch_pollen: [1, null, 42] } }),
      });
    expect(await api.fetchPollen(ok)).toEqual({
      alder_pollen: 0,
      birch_pollen: 42,
      grass_pollen: 0,
    });
    expect(
      await api.fetchPollen(() => Promise.reject(new Error("offline"))),
    ).toEqual({});
  });
});
