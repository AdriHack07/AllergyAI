#!/usr/bin/env node
// The video machine: research, script, film, voice, edit, post (docs/marketing/VIDEO.md).
//   node scripts/marketing/video/weekly.mjs [--date YYYY-MM-DD] [--out dir]
//
// MARKETING_VIDEO decides what happens with the result:
//   (not set)  nothing runs in the workflow; by hand it makes the video and stops
//   issue      opens a GitHub issue with the video and the text to post by hand
//   draft      also puts it into Buffer as drafts to approve
//   live       Buffer posts it by itself
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fetchPollen, issueTitle, pickPost } from "../weekly.mjs";
import { loadScripts, problems } from "./check.mjs";
import { createBuffer } from "./publish.mjs";
import { render } from "./render.mjs";
import { writeScript } from "./write.mjs";

const LABEL = "marketing-video";
const MODES = ["issue", "draft", "live"];

/** Next 18:00 in Vienna, when people are home. */
export function dueAt(now) {
  for (let hours = 1; hours <= 26; hours++) {
    const at = new Date(now.getTime() + hours * 3600_000);
    at.setUTCMinutes(0, 0, 0);
    const hour = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Vienna",
    }).format(at);
    if (hour === "18") return at.toISOString();
  }
  throw new Error("no 18:00 found");
}

/** Hand-written scripts first, then new ones from the research. */
export async function chooseScript({ date, pollen, usedTitles, results, key }) {
  const ready = pickPost(loadScripts(), date, pollen, usedTitles);
  if (ready) return ready;
  return writeScript(
    {
      date,
      pollen_vienna_next_days_grains_per_m3: pollen,
      recent_titles: usedTitles.slice(0, 40),
      how_earlier_videos_did: results,
    },
    { key },
  );
}

export function issueText({ script, name, posted, mode, runUrl }) {
  const said = script.scenes
    .flatMap((s) => s.say.map((l) => l.text.replaceAll("*", "")))
    .join(" ");
  const intro = posted
    ? posted
        .map(
          (r) =>
            `- ${r.service}: ${r.ok ? (mode === "draft" ? "draft, waiting for your OK in Buffer" : "scheduled") : `**failed** (${r.detail})`}`,
        )
        .join("\n")
    : "Post the video on Instagram, TikTok and YouTube with the text below, then close this issue.";
  return [
    intro,
    `Video: [download](${runUrl}) (at the bottom, under Artifacts)`,
    `**${script.title}**\n\n\`\`\`text\n${script.caption}\n\`\`\``,
    `Spoken: ${said}`,
  ]
    .join("\n\n")
    .replaceAll("{{name}}", name);
}

async function github(path, init = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    },
  });
  if (!response.ok) throw new Error(`GitHub ${response.status} on ${path}`);
  return response.json();
}

async function main() {
  const { env, argv } = process;
  const option = (flag) => {
    const i = argv.indexOf(flag);
    return i < 0 ? undefined : argv[i + 1];
  };
  const mode = env.MARKETING_VIDEO || null;
  if (mode && !MODES.includes(mode))
    throw new Error(`MARKETING_VIDEO must be one of ${MODES.join(", ")}`);
  const buffer = env.BUFFER_API_KEY ? createBuffer(env.BUFFER_API_KEY) : null;
  if ((mode === "draft" || mode === "live") && !buffer)
    throw new Error(
      `MARKETING_VIDEO is ${mode}, but BUFFER_API_KEY is missing`,
    );

  const repo = env.GITHUB_REPOSITORY;
  const date = option("--date") ?? new Date().toISOString().slice(0, 10);
  const out = resolve(option("--out") ?? "video-out");
  const issues = mode
    ? await github(
        `/repos/${repo}/issues?labels=${LABEL}&state=all&per_page=100`,
      )
    : [];
  if (mode === "issue" && issues.some((i) => i.state === "open")) {
    console.log("The last video is still waiting to be posted, so no new one.");
    return;
  }

  const script = await chooseScript({
    date,
    pollen: await fetchPollen(),
    usedTitles: issues.map((i) => i.title),
    results: buffer ? await buffer.results() : [],
    key: env.GEMINI_API_KEY,
  });
  if (!script) {
    console.log("Nothing to say this week, so no video.");
    return;
  }
  const wrong = problems(script);
  if (wrong.length) throw new Error(`${script.id}: ${wrong.join("; ")}`);

  mkdirSync(out, { recursive: true });
  const { name } = JSON.parse(readFileSync("apps/web/src/site.json", "utf8"));
  const fill = (s) => s.replaceAll("{{name}}", name);
  writeFileSync(join(out, "script.json"), JSON.stringify(script, null, 2));
  writeFileSync(join(out, "caption.txt"), fill(script.caption));
  const video = await render(script, out);
  console.log(`${script.id}: ${video.seconds.toFixed(1)} s, ${video.file}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, "made=true\n");
  if (!mode) return;

  const posted =
    mode === "issue"
      ? null
      : await buffer.post({
          file: video.file,
          title: fill(script.title),
          caption: fill(script.caption),
          coverMs: Math.round(video.cover * 1000),
          dueAt: dueAt(new Date()),
          draft: mode === "draft",
        });
  // The issue is also the memory of what was used, so it is always written.
  const issue = await github(`/repos/${repo}/issues`, {
    method: "POST",
    body: JSON.stringify({
      title: issueTitle(script, date.slice(0, 4)),
      body: issueText({
        script,
        name,
        posted,
        mode,
        runUrl: `https://github.com/${repo}/actions/runs/${env.GITHUB_RUN_ID}`,
      }),
      labels: [LABEL],
      assignees: [repo.split("/")[0]],
    }),
  });
  if (posted?.every((r) => r.ok) && mode === "live")
    await github(`/repos/${repo}/issues/${issue.number}`, {
      method: "PATCH",
      body: JSON.stringify({ state: "closed" }),
    });
  if (posted?.some((r) => !r.ok)) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
