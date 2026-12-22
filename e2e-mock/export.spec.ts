import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { byTestId, expectNoSeriousA11yViolations } from "./helpers.js";

// AAI-032 on the demo build: Settings → download all data as JSON and entries as CSV.
test("Settings: download my data as JSON and CSV", async ({ page }) => {
  await page.goto("/settings");
  await byTestId(page, "add-samples").click();
  await expect(byTestId(page, "samples-result")).toHaveText(
    "Added 30 sample entries.",
  );
  await byTestId(page, "open-data").click();

  const [json] = await Promise.all([
    page.waitForEvent("download"),
    byTestId(page, "export-json").click(),
  ]);
  expect(json.suggestedFilename()).toMatch(
    /^allergyai-export-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const bundle = JSON.parse(await readFile(await json.path(), "utf8")) as {
    format_version: string;
    source: string;
    episodes: unknown[];
  };
  expect(bundle.format_version).toBe("1");
  expect(bundle.source).toBe("demo");
  expect(bundle.episodes).toHaveLength(30);
  await expect(byTestId(page, "export-result")).toHaveText(
    "Your file is ready. Check your downloads.",
  );

  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    byTestId(page, "export-csv").click(),
  ]);
  const lines = (await readFile(await csv.path(), "utf8"))
    .trimEnd()
    .split("\r\n");
  expect(lines[0]).toMatch(/^id,started_at,timezone,severity,/);
  expect(lines).toHaveLength(31);
  await expectNoSeriousA11yViolations(page);
});
