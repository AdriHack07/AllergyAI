// Films the real app (demo web build, made-up entries) for the weekly video.
// Time is stepped by hand, one frame at a time, so the clips are smooth on any machine.
/* global document */
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const PORT = "4178";
const BASE = `http://127.0.0.1:${PORT}`;
export const FPS = 30;
export const VIEW = { width: 402, height: 818 };
/** A Friday in birch season. */
const NOW = new Date("2027-04-23T09:41:00+02:00");

const byId = (page, id) => page.locator(`[data-testid="${id}"]:visible`);

/** Steps for each clip. `hold` records n seconds, `tap` records a finger press. */
const CLIPS = {
  /** Three taps: a face, a symptom, done. */
  log: async ({ page, hold, tap }) => {
    await open(page, "/log");
    await hold(0.7);
    await tap(byId(page, "face-2"));
    await hold(1.1);
    await tap(byId(page, "symptom-sneezing"));
    await hold(2.2);
  },
  /** A day in the calendar, with the pollen, weather and air the app added. */
  history: async ({ page, hold, tap }) => {
    await open(page, "/timeline");
    await hold(0.8);
    await tap(byId(page, "day-2027-04-21"));
    await hold(3);
  },
  today: async ({ page, hold }) => {
    await open(page, "/log");
    await hold(3.5);
  },
  data: async ({ page, hold, tap }) => {
    await open(page, "/settings");
    await hold(0.6);
    await tap(byId(page, "open-data"));
    await hold(2.6);
  },
  /** The app's own sample analysis (made-up entries, labelled as an example). */
  analysis: async ({ page, hold }) => {
    await open(page, "/example");
    await hold(4.5);
  },
};
export const CLIP_NAMES = Object.keys(CLIPS);

async function open(page, path) {
  await page.goto(BASE + path);
  await page.addStyleTag({
    content: '[data-testid="demo-banner"]{display:none!important}',
  });
  await page.clock.runFor(1500);
  await page.waitForTimeout(300);
}

/** Sample entries without their demo labels, and nothing logged yet today. */
async function seed(page) {
  await page.goto(`${BASE}/settings`);
  await byId(page, "add-samples").click();
  await page.clock.runFor(1000);
  await byId(page, "samples-result").waitFor();
  await page.evaluate(() => {
    const clean = (key, change) => {
      const text = (localStorage.getItem(key) ?? "[]")
        .replaceAll(" (demo values)", "")
        .replaceAll('"source":"demo"', '"source":"open-meteo-forecast"');
      localStorage.setItem(key, JSON.stringify(change(JSON.parse(text))));
    };
    clean("allergyai.demo.v1.episodes", (list) =>
      list
        .filter((e) => !e.started_at.startsWith("2027-04-23"))
        .map((e) => ({ ...e, exposures: [], notes: "" })),
    );
    clean("allergyai.demo.v1.checkins", (list) => list);
  });
}

/** Films the named clips into `out/<clip>/00000.jpg…` and returns frame counts and taps. */
export async function film(names, lang, out) {
  const server = spawn(
    "node",
    ["scripts/grind/serve-static.mjs", "apps/mobile/dist"],
    { cwd: ROOT, env: { ...process.env, PORT }, stdio: "ignore" },
  );
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM,
  });
  const result = {};
  try {
    await new Promise((done) => setTimeout(done, 1000));
    for (const name of new Set(names)) {
      const context = await browser.newContext({
        viewport: VIEW,
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        locale: lang === "de" ? "de-AT" : "en-GB",
        timezoneId: "Europe/Vienna",
      });
      const page = await context.newPage();
      await page.clock.install({ time: NOW });
      await page.goto(BASE);
      await page.getByRole("button", { name: /^(Continue|Weiter)$/ }).click();
      await byId(page, "consent-health_data").click();
      await byId(page, "consent-continue").click();
      await page.clock.runFor(1000);
      await seed(page);

      const dir = join(out, name);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const taps = [];
      let frame = 0;
      const shoot = async () => {
        await page.clock.runFor(1000 / FPS);
        // CSS animations ignore the page clock, so they are stepped too.
        await page.evaluate((ms) => {
          for (const a of document.getAnimations()) {
            if (a.playState !== "paused") a.pause();
            const end = a.effect?.getComputedTiming().endTime ?? 0;
            const next = Number(a.currentTime ?? 0) + ms;
            if (next >= end && Number.isFinite(end)) a.finish();
            else a.currentTime = next;
          }
        }, 1000 / FPS);
        const file = `${String(frame).padStart(5, "0")}.jpg`;
        await page.screenshot({
          path: join(dir, file),
          type: "jpeg",
          quality: 88,
        });
        frame += 1;
      };
      const hold = async (seconds) => {
        for (let i = 0; i < seconds * FPS; i++) await shoot();
      };
      const tap = async (target) => {
        const box = await target.boundingBox();
        if (!box) throw new Error(`${name}: nothing to tap`);
        // The finger lands a moment before the screen reacts.
        taps.push({
          at: frame / FPS + 0.3,
          x: (box.x + box.width / 2) / VIEW.width,
          y: (box.y + box.height / 2) / VIEW.height,
        });
        await hold(0.4);
        await target.click();
      };
      await CLIPS[name]({ page, hold, tap });
      const text = await page.locator("body").innerText();
      if (/\bdemo\b/i.test(text)) throw new Error(`${name} shows a demo label`);
      await context.close();
      result[name] = { frames: frame, taps };
    }
  } finally {
    await browser.close();
    server.kill();
  }
  writeFileSync(join(out, "clips.json"), JSON.stringify(result));
  return result;
}
