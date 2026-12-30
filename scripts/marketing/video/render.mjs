#!/usr/bin/env node
// Turns one script into a finished vertical video.
//   node scripts/marketing/video/render.mjs <script.json> <out dir> [de|en]
// Needs the demo web build (`pnpm grind:build`), ffmpeg, Python with
// scripts/marketing/video/requirements.txt, and PIPER_VOICE (docs/marketing/VIDEO.md).
/* global document, seek, setup */
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { film, FPS } from "./film.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const WORKERS = 3;
const SMALL = {
  de: "Ersetzt keine ärztliche Abklärung.<br>Stimme: computererzeugt",
  en: "Does not replace medical advice.<br>Voice: computer-generated",
};
/** How far the picture moves in on a clip whose point is small. */
const ZOOM = { history: 1.5 };
const PAID = { de: "Mit Premium", en: "With Premium" };

const inline = (path, type) =>
  `data:${type};base64,${readFileSync(join(ROOT, path)).toString("base64")}`;

function run(command, args) {
  const done = spawnSync(command, args, { stdio: "inherit" });
  if (done.status !== 0) throw new Error(`${command} failed`);
}

export async function render(script, out, lang = "de") {
  const work = join(out, "work");
  mkdirSync(work, { recursive: true });
  const { name } = JSON.parse(
    readFileSync(join(ROOT, "apps/web/src/site.json"), "utf8"),
  );
  const text = JSON.stringify(script).replaceAll("{{name}}", name);
  writeFileSync(join(work, "script.json"), text);
  const voice = process.env.PIPER_VOICE;
  if (!voice) throw new Error("PIPER_VOICE is not set");
  run("python3", [
    join(HERE, "sound.py"),
    join(work, "script.json"),
    voice,
    work,
  ]);
  const { seconds, scenes } = JSON.parse(
    readFileSync(join(work, "timeline.json"), "utf8"),
  );
  const clips = await film(
    scenes.flatMap((s) => (s.clip ? [s.clip] : [])),
    lang,
    work,
  );
  for (const scene of scenes.filter((s) => s.clip)) {
    scene.clipTaps = clips[scene.clip].taps;
    scene.clipFrames = clips[scene.clip].frames;
    scene.clipUrl = `http://clips.local/${scene.clip}`;
    if (scene.taps.length > scene.clipTaps.length)
      throw new Error(`${scene.clip} has only ${scene.clipTaps.length} taps`);
  }
  const data = {
    scenes,
    fps: FPS,
    zoom: ZOOM,
    icon: inline("apps/mobile/assets/icon.svg", "image/svg+xml"),
    small: SMALL[lang],
    paid: PAID[lang],
  };
  const fonts =
    `@font-face{font-family:Title;src:url(${inline("node_modules/@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf", "font/ttf")})}` +
    `@font-face{font-family:Label;src:url(${inline("node_modules/@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf", "font/ttf")})}`;

  const total = Math.round(seconds * FPS);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  });
  const encoder = spawn(
    "ffmpeg",
    // prettier-ignore
    ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(FPS), "-i", "-",
     "-i", join(work, "audio.wav"),
     "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
     "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709",
     "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
     "-af", "volume=4dB,alimiter=limit=0.84:level=disabled", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
     "-movflags", "+faststart", "-shortest", join(out, "video.mp4")],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  try {
    const pages = await Promise.all(
      Array.from({ length: WORKERS }, async () => {
        const page = await browser.newPage({
          viewport: { width: 1080, height: 1920 },
        });
        await page.route("http://clips.local/**", (route) => {
          const [clip, file] = new URL(route.request().url()).pathname
            .split("/")
            .slice(1);
          return route.fulfill({
            path: join(work, basename(clip), basename(file)),
          });
        });
        await page.addInitScript(`window.data=${JSON.stringify(data)}`);
        await page.goto(pathToFileURL(join(HERE, "stage.html")).href);
        await page.addStyleTag({ content: fonts });
        await page.evaluate(async () => {
          await Promise.all(
            ["Title", "Label"].map((f) => document.fonts.load(`40px ${f}`)),
          );
          setup();
        });
        return page;
      }),
    );
    // Each page draws every third frame; they are written in order.
    for (let first = 0; first < total; first += WORKERS) {
      const images = await Promise.all(
        pages.map(async (page, i) => {
          if (first + i >= total) return null;
          await page.evaluate((t) => seek(t), (first + i) / FPS);
          return page.screenshot({ type: "jpeg", quality: 94 });
        }),
      );
      for (const image of images)
        if (image && !encoder.stdin.write(image))
          await new Promise((done) => encoder.stdin.once("drain", done));
    }
    const cover = scenes[0].end - 0.2;
    await pages[0].evaluate((t) => seek(t), cover);
    await pages[0].screenshot({
      path: join(out, "cover.jpg"),
      type: "jpeg",
      quality: 90,
    });
    encoder.stdin.end();
    const code = await new Promise((done) => encoder.on("close", done));
    if (code !== 0) throw new Error("ffmpeg failed");
    return { seconds, cover, file: join(out, "video.mp4") };
  } finally {
    encoder.stdin.destroy();
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [path, out, lang] = process.argv.slice(2);
  const result = await render(
    JSON.parse(readFileSync(path, "utf8")),
    out,
    lang,
  );
  console.log(`${result.file}: ${result.seconds.toFixed(1)} s`);
}
