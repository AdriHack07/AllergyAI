import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as checkModule from "../marketing/video/check.mjs";
// @ts-expect-error -- plain ESM script without type declarations
import * as publishModule from "../marketing/video/publish.mjs";
// @ts-expect-error -- plain ESM script without type declarations
import * as weeklyModule from "../marketing/video/weekly.mjs";
// @ts-expect-error -- plain ESM script without type declarations
import * as writeModule from "../marketing/video/write.mjs";

interface Scene {
  type: string;
  ground: string;
  mood?: number;
  clip?: string;
  taps?: number;
  say: { text: string }[];
}
interface Script {
  id: string;
  title: string;
  caption: string;
  facts: string[];
  scenes: Scene[];
}
const { loadScripts, problems } = checkModule as {
  loadScripts: () => Script[];
  problems: (script: unknown, date?: string) => string[];
};
const { createBuffer } = publishModule as {
  createBuffer: (
    key: string,
    options: { fetcher: unknown },
  ) => {
    post: (
      video: object,
    ) => Promise<{ service: string; ok: boolean; detail: string }[]>;
    results: () => Promise<unknown[]>;
  };
};
const { chooseScript, dueAt, issueText } = weeklyModule as {
  chooseScript: (input: object) => Promise<Script | null>;
  dueAt: (now: Date) => string;
  issueText: (input: object) => string;
};
const { writeScript } = writeModule as {
  writeScript: (research: object, options: object) => Promise<Script | null>;
};

const scripts = loadScripts();
const [first] = scripts;
if (!first) throw new Error("no scripts");
const change = (edit: (script: Script) => void): Script => {
  const copy = structuredClone(first);
  edit(copy);
  return copy;
};
const say = (text: string) =>
  change((s) => {
    const scene = s.scenes[1];
    if (scene) scene.say = [{ text }];
  });

describe("video scripts", () => {
  it.each(scripts.map((s) => [s.id, s] as const))("%s passes", (_, script) => {
    expect(problems(script)).toEqual([]);
  });

  it.each([
    ["a price claim", "Die App ist kostenlos."],
    ["a diagnosis", "Du hast eine Allergie."],
    ["a promise", "Nie wieder niesen."],
    ["treatment", "Nimm eine Tablette."],
    ["a review", "Unsere Nutzer lieben sie."],
    ["a fact without a source", "Die Birke blüht im April."],
    ["a number without a source", "Schon 20 Leute niesen."],
    [
      "a long line",
      "Das ist ein sehr langer Satz, der niemals auf den Schirm passt.",
    ],
  ])("refuses %s", (_, text) => {
    expect(problems(say(text))).not.toEqual([]);
  });

  it("allows a plant in a question and in a backed statement", () => {
    expect(problems(say("Die Birke?"))).toEqual([]);
    const backed = say("Die Birke beginnt Ende März.");
    backed.facts = ["birch-start"];
    backed.caption = "Quelle: MedUni Wien, Pollenservice Wien";
    expect(problems(backed, "2027-03-20")).toEqual([]);
    expect(problems(backed, "2027-08-20").join()).toContain("out of season");
  });

  it("refuses a missing ending and junk", () => {
    expect(problems(change((s) => s.scenes.pop()))).not.toEqual([]);
    expect(problems(null)).not.toEqual([]);
    expect(problems({ title: "x", scenes: [{}] })).not.toEqual([]);
  });
});

const answer = (draft: unknown) => ({
  ok: true,
  json: () =>
    Promise.resolve({
      candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }],
    }),
});
const draft = { ...first, scenes: first.scenes.slice(0, -1) };

describe("writing", () => {
  const research = { date: "2027-06-15" };

  it("tells the model what was wrong and takes the corrected draft", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(answer({ ...draft, title: "Gratis!" }))
      .mockResolvedValueOnce(answer(draft));
    const script = await writeScript(research, { key: "k", fetcher });
    expect(script?.id).toBe("2027-06-15-hatschi-schon-wieder");
    expect(problems(script)).toEqual([]);
    const body = (fetcher.mock.calls[1]?.[1] as { body: string }).body;
    expect(body).toContain("Gratis");
    warn.mockRestore();
  });

  it("gives up instead of letting a bad draft through", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const fetcher = vi.fn().mockResolvedValue(answer({ title: "x" }));
    expect(await writeScript(research, { key: "k", fetcher })).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(await writeScript(research, {})).toBeNull();
    warn.mockRestore();
  });

  it("uses the hand-written scripts first, each once a year", async () => {
    const input = { date: "2027-01-12", pollen: {}, results: [] };
    const one = await chooseScript({ ...input, usedTitles: [] });
    expect(one?.id).toBe("01-hatschi");
    const two = await chooseScript({
      ...input,
      usedTitles: ["Marketing post 01-hatschi (2027)"],
    });
    expect(two?.id).toBe("02-gute-tage");
  });
});

describe("posting", () => {
  const file = join(mkdtempSync(join(tmpdir(), "video-")), "video.mp4");
  writeFileSync(file, "film");
  interface Call {
    query?: string;
    variables?: { input?: Record<string, unknown> };
  }
  function fakeBuffer(refuse?: string) {
    const calls: Call[] = [];
    const fetcher = (url: string, init: { body: unknown }) => {
      const reply = (value: unknown) =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(value),
        });
      if (url.includes("uploads"))
        return reply({ id: "asset", status: "ready" });
      const call = JSON.parse(String(init.body)) as Call;
      calls.push(call);
      if (call.query?.includes("account"))
        return reply({ data: { account: { organizations: [{ id: "org" }] } } });
      if (call.query?.includes("channels("))
        return reply({
          data: {
            channels: [
              { id: "i", service: "instagram" },
              { id: "t", service: "tiktok" },
              { id: "y", service: "youtube" },
              { id: "x", service: "twitter" },
            ],
          },
        });
      const failed = call.variables?.input?.channelId === refuse;
      return reply({
        data: {
          createPost: failed ? { message: "no" } : { post: { id: "p" } },
        },
      });
    };
    return { calls, buffer: createBuffer("key", { fetcher }) };
  }
  const video = {
    file,
    title: "T",
    caption: "C",
    coverMs: 1000,
    dueAt: "2027-01-12T17:00:00.000Z",
    draft: true,
  };

  it("posts to the three video platforms and labels the synthetic voice", async () => {
    const { calls, buffer } = fakeBuffer();
    const results = await buffer.post(video);
    expect(results.map((r) => r.service)).toEqual([
      "instagram",
      "tiktok",
      "youtube",
    ]);
    const posts = calls.filter((c) => c.query?.includes("createPost"));
    expect(posts).toHaveLength(3);
    for (const { variables } of posts) {
      expect(variables?.input?.saveToDraft).toBe(true);
      expect(JSON.stringify(variables?.input?.metadata)).toContain(
        '"isAiGenerated":true',
      );
    }
  });

  it("reports one refusing platform and still posts to the others", async () => {
    const results = await fakeBuffer("t").buffer.post(video);
    expect(results.map((r) => r.ok)).toEqual([true, false, true]);
  });

  it("goes out at 18:00 in Vienna, in winter and summer", () => {
    expect(dueAt(new Date("2027-01-12T05:23:00Z"))).toBe(
      "2027-01-12T17:00:00.000Z",
    );
    expect(dueAt(new Date("2027-07-13T17:30:00Z"))).toBe(
      "2027-07-14T16:00:00.000Z",
    );
  });

  it("writes an issue without placeholders", () => {
    const text = issueText({
      script: first,
      name: "Anther",
      posted: null,
      mode: "issue",
      runUrl: "https://example.test",
    });
    expect(text).toContain("Anther");
    expect(text).not.toContain("{{");
  });
});
