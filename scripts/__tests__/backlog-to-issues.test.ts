import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error -- plain ESM script without type declarations
import * as backlog from "../backlog-to-issues.mjs";

interface Issue {
  number: number;
  key: string;
  title: string;
  milestone?: string;
  deps: number[];
  body: string;
}
const api = backlog as {
  parseBacklog: (md: string) => Issue[];
  issueTitle: (i: Issue) => string;
};

describe("parseBacklog", () => {
  const markdown = readFileSync(
    resolve(import.meta.dirname, "../../BACKLOG.md"),
    "utf8",
  );
  const issues = api.parseBacklog(markdown);

  // Numbers may have gaps: threads reserve blocks so their issues don't collide.
  it("finds every issue heading once, in order, with milestones", () => {
    const headings = [...markdown.matchAll(/^### AAI-(\d+)/gm)].map((m) =>
      Number(m[1]),
    );
    const numbers = issues.map((i) => i.number);
    expect(numbers).toEqual(headings);
    expect(numbers).toEqual([...new Set(numbers)].sort((a, b) => a - b));
    expect(numbers.slice(0, 64)).toEqual(
      Array.from({ length: 64 }, (_, k) => k + 1),
    );
    expect(issues.every((i) => i.milestone?.startsWith("milestone:"))).toBe(
      true,
    );
  });

  it("parses titles and deps", () => {
    const first = issues[0]!;
    expect(api.issueTitle(first)).toBe("AAI-001: Monorepo scaffold");
    expect(first.deps).toEqual([]);
    expect(first.milestone).toBe("milestone:V0");
    const spike = issues.find((i) => i.number === 10)!;
    expect(spike.deps).toEqual([5, 6, 8]);
    expect(issues.find((i) => i.number === 39)!.milestone).toBe(
      "milestone:landing",
    );
    // Issues added after planning sit under a later "Milestone V2" header.
    expect(issues.find((i) => i.number === 44)!.milestone).toBe("milestone:V2");
    expect(issues.find((i) => i.number === 45)!.milestone).toBe(
      "milestone:design",
    );
    expect(issues.find((i) => i.number === 55)!.milestone).toBe(
      "milestone:landing",
    );
  });

  it("every dependency points to an earlier issue", () => {
    for (const i of issues)
      for (const d of i.deps) expect(d).toBeLessThan(i.number);
  });
});
