import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { demoEpisodes } from "./demo.js";
import {
  CSV_COLUMNS,
  csvCell,
  episodesCsv,
  exportAttribution,
  ExportBundle,
  exportJsonSchema,
} from "./export.js";

const repoFile = (path: string): string =>
  fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const episodes = demoEpisodes(new Date("2026-05-20T12:00:00Z"), 3).map(
  ({ demo_key, ...e }) => ({
    ...e,
    id: demo_key,
    red_flag: false,
    red_flag_rules: [],
    created_at: e.started_at,
    updated_at: e.started_at,
  }),
);

describe("export (AAI-032)", () => {
  it("schemas/export.schema.json is generated from the zod schema", () => {
    const file = JSON.parse(
      readFileSync(repoFile("schemas/export.schema.json"), "utf8"),
    ) as unknown;
    // Regenerate: npx tsx -e 'import {exportJsonSchema} from "./packages/core/src/export.ts"; console.log(JSON.stringify(exportJsonSchema(), null, 2))' > schemas/export.schema.json
    expect(file).toEqual(exportJsonSchema());
  });

  it("accepts a full bundle and rejects unknown fields", () => {
    const bundle = {
      format_version: "1",
      exported_at: "2026-05-20T12:00:00Z",
      source: "demo",
      profile: null,
      episodes,
      check_ins: [],
      reports: [],
      attribution: exportAttribution(episodes),
    };
    expect(ExportBundle.safeParse(bundle).success).toBe(true);
    expect(ExportBundle.safeParse({ ...bundle, extra: 1 }).success).toBe(false);
  });

  it("collects each attribution line once", () => {
    expect(exportAttribution(episodes)).toHaveLength(1);
    expect(exportAttribution([{ context: null }])).toEqual([]);
  });

  it("writes one CSV row per episode with every column", () => {
    const lines = episodesCsv(episodes).trimEnd().split("\r\n");
    expect(lines[0]).toBe(CSV_COLUMNS.join(","));
    expect(lines).toHaveLength(episodes.length + 1);
    for (const line of lines.slice(1))
      expect(line.split(",").length).toBeGreaterThanOrEqual(CSV_COLUMNS.length);
  });

  it("quotes CSV cells and defuses spreadsheet formulas", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(null)).toBe("");
  });
});
