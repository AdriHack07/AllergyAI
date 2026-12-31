/**
 * AAI-115: reads the usage counts and opens the next iteration issue.
 *   pnpm iteration:weekly          prints the plan
 *   pnpm iteration:weekly --open   opens the issue (workflow iteration-weekly)
 */
import { readFileSync } from "node:fs";
import { EXPERIMENTS } from "core";
import { z } from "zod";
import { Ideas, Readout, planWeek } from "./plan.js";

const LABEL = "iteration";

async function getJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  // The address and the answer stay out of the public log.
  if (!response.ok)
    throw new Error(`Request failed: ${String(response.status)}`);
  return response.json();
}

async function main() {
  const open = process.argv.includes("--open");
  const { USAGE_URL, USAGE_READOUT_TOKEN, GITHUB_TOKEN, GITHUB_REPOSITORY } =
    process.env;
  if (!USAGE_URL || !USAGE_READOUT_TOKEN) {
    console.log("Off: USAGE_URL and USAGE_READOUT_TOKEN are not set.");
    return;
  }
  const repo = GITHUB_REPOSITORY ?? "AdriHack07/AllergyAI";
  const github = (path: string, init: RequestInit = {}) =>
    getJson(`https://api.github.com/repos/${repo}${path}`, {
      ...init,
      headers: {
        accept: "application/vnd.github+json",
        ...(GITHUB_TOKEN ? { authorization: `Bearer ${GITHUB_TOKEN}` } : {}),
      },
    });
  const past = z
    .array(z.object({ title: z.string(), state: z.string() }))
    .parse(await github(`/issues?labels=${LABEL}&state=all&per_page=100`));
  if (past.some((issue) => issue.state === "open")) {
    console.log("The last iteration issue is still open, so no new one.");
    return;
  }
  const plan = planWeek({
    rows: Readout.parse(
      await getJson(USAGE_URL, {
        headers: { authorization: `Bearer ${USAGE_READOUT_TOKEN}` },
      }),
    ),
    experiments: EXPERIMENTS,
    ideas: Ideas.parse(
      JSON.parse(
        readFileSync(
          new URL("../../config/iteration-ideas.json", import.meta.url),
          "utf8",
        ),
      ),
    ),
    pastTitles: past.map((issue) => issue.title),
    today: new Date().toISOString().slice(0, 10),
  });
  console.log(plan.note);
  if (!plan.issue) return;
  if (!open) {
    console.log(`\n${plan.issue.title}\n\n${plan.issue.body}`);
    return;
  }
  await github("/issues", {
    method: "POST",
    body: JSON.stringify({ ...plan.issue, labels: [LABEL] }),
  });
}

await main();
