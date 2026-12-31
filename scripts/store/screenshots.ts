/**
 * `pnpm store:screenshots`: draws the App Store screenshots (docs/APP-STORE.md) from the
 * real screens. Needs the demo web build (`pnpm grind:build`). All entries are made up.
 * Output: apps/mobile/store-screenshots/<lang>/, 1320 x 2868 (Apple's 6.9 inch size),
 * git-ignored. Neither the app name nor the icon appears, so changing them needs no redraw.
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "@playwright/test";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OUT = join(ROOT, "apps/mobile/store-screenshots");
const PORT = "4179";
const BASE = `http://127.0.0.1:${PORT}`;
/** A Friday in birch season, at Apple's usual screenshot time. */
const NOW = new Date("2027-04-23T09:41:00+02:00");
const TODAY = "2027-04-23";

const WIDTH = 440;
const HEIGHT = 956;
const SCALE = 3;
/** Drawn around the web page, which has no status bar of its own. */
const STATUS_BAR = 56;

const SCREENS = [
  "today",
  "log",
  "history",
  "analysis",
  "trigger",
  "data",
] as const;
type Screen = (typeof SCREENS)[number];
type Lang = "en" | "de";
type Captions = Record<Screen | "paid", string>;

const LOOK: Record<Screen, { bg: string; ink: string; petal: string }> = {
  today: { bg: "#D8E8DF", ink: "#145238", petal: "#FFFFFF" },
  log: { bg: "#FBE7A6", ink: "#3D3210", petal: "#FFFFFF" },
  history: { bg: "#1E7A52", ink: "#FFFFFF", petal: "#5FAE86" },
  analysis: { bg: "#D8E8DF", ink: "#145238", petal: "#FFFFFF" },
  trigger: { bg: "#FBE7A6", ink: "#3D3210", petal: "#FFFFFF" },
  data: { bg: "#1E7A52", ink: "#FFFFFF", petal: "#5FAE86" },
};
/** A nearly empty page is drawn larger and runs off the bottom. */
const ZOOM: Partial<Record<Screen, number>> = { data: 0.92 };
/** The paid screens say so (App Review Guidelines 2.3.2). */
const PAID: readonly Screen[] = ["analysis", "trigger"];

const byId = (page: Page, id: string) =>
  page.locator(`[data-testid="${id}"]:visible`);

const EPISODES = "allergyai.demo.v1.episodes";
const CHECK_INS = "allergyai.demo.v1.checkins";
interface Entry {
  started_at: string;
  exposures: unknown[];
  context: { pollen_grains_m3?: { birch: number } } | null;
}

/** Turns the demo's sample data into a calm, plausible week and unlocks Premium. */
async function seed(page: Page): Promise<void> {
  await page.goto(`${BASE}/settings`);
  await byId(page, "add-samples").click();
  await byId(page, "samples-result").waitFor();
  const read = async (key: string) =>
    JSON.parse(
      ((await page.evaluate((k) => localStorage.getItem(k), key)) ?? "[]")
        .replaceAll(" (demo values)", "")
        .replaceAll('"source":"demo"', '"source":"open-meteo-forecast"'),
    ) as Entry[];
  const write = (key: string, value: string) =>
    page.evaluate(
      ([k, v]) => {
        localStorage.setItem(k ?? "", v ?? "");
      },
      [key, value],
    );

  // The samples' exposures are free text in English only.
  const entries = (await read(EPISODES)).map((e) => ({ ...e, exposures: [] }));
  const birch = (e: Entry) => e.context?.pollen_grains_m3?.birch ?? 0;
  const [source] = [...entries].sort((a, b) => birch(b) - birch(a));
  if (!source) throw new Error("no sample entries");
  const today = {
    ...source,
    id: "store-today",
    started_at: `${TODAY}T05:20:00.000Z`,
    severity: 2,
    symptoms: ["sneezing", "itchy_eyes"],
    notes: "",
  };
  await write(
    EPISODES,
    JSON.stringify([
      ...entries.filter((e) => !e.started_at.startsWith(TODAY)),
      today,
    ]),
  );
  await write(CHECK_INS, JSON.stringify(await read(CHECK_INS)));
  await write("allergyai.demo.v1.premium", "1");
}

/** Opens a path without the demo build's own label. */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(BASE + path);
  await page.addStyleTag({
    content: '[data-testid="demo-banner"]{display:none!important}',
  });
}

const GO: Record<Screen, (page: Page) => Promise<void>> = {
  today: (page) => open(page, "/log"),
  log: async (page) => {
    await open(page, "/log");
    await byId(page, "face-2").click();
    await byId(page, "symptom-sneezing").click();
    await byId(page, "add-location").waitFor();
  },
  history: (page) => open(page, "/timeline"),
  analysis: (page) => open(page, "/trends"),
  trigger: async (page) => {
    await open(page, "/trends");
    await page
      .locator('[data-testid^="factor-pollen"]:visible')
      .first()
      .click();
  },
  data: async (page) => {
    await open(page, "/settings");
    await byId(page, "open-data").click();
  },
};

async function capture(
  browser: Browser,
  lang: Lang,
): Promise<Map<Screen, string>> {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT - STATUS_BAR },
    deviceScaleFactor: SCALE,
    isMobile: true,
    hasTouch: true,
    locale: lang === "en" ? "en-GB" : "de-AT",
    timezoneId: "Europe/Vienna",
  });
  const page = await context.newPage();
  await page.clock.install({ time: NOW });
  await page.goto(BASE);
  await page.getByRole("button", { name: /^(Continue|Weiter)$/ }).click();
  await byId(page, "consent-health_data").click();
  await byId(page, "consent-continue").click();
  // Setup: the home place, then the reminder.
  await byId(page, "setup-skip").click();
  await byId(page, "setup-remind").waitFor();
  await byId(page, "setup-skip").click();
  await byId(page, "face-0").waitFor();
  await seed(page);

  const shots = new Map<Screen, string>();
  // "log" saves an entry that History would show, so it comes last.
  const order = [...SCREENS].sort(
    (a, b) => Number(a === "log") - Number(b === "log"),
  );
  for (const screen of order) {
    await GO[screen](page);
    await page.waitForTimeout(1200); // entry animations
    const label = /.*\bdemo\b.*/i.exec(await page.locator("body").innerText());
    if (label) throw new Error(`${lang}/${screen} still says: ${label[0]}`);
    const png = await page.screenshot();
    shots.set(screen, `data:image/png;base64,${png.toString("base64")}`);
  }
  await context.close();
  return shots;
}

async function font(path: string): Promise<string> {
  const file = join(ROOT, "node_modules/@expo-google-fonts", path);
  return `data:font/ttf;base64,${(await readFile(file)).toString("base64")}`;
}

const escapeHtml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function flower(petal: string): string {
  const petals = Array.from(
    { length: 8 },
    (_, i) =>
      `<ellipse cx="0" cy="-62" rx="27" ry="50" transform="rotate(${String(i * 45 + 12)})"/>`,
  ).join("");
  return `<svg viewBox="-115 -115 230 230"><g fill="${petal}">${petals}</g></svg>`;
}

function slide(
  screen: Screen,
  shot: string,
  captions: Captions,
  fonts: { title: string; text: string },
): string {
  const { bg, ink, petal } = LOOK[screen];
  const index = SCREENS.indexOf(screen);
  const popup = screen === "log";
  const paid = PAID.includes(screen)
    ? `<p class="paid">${escapeHtml(captions.paid)}</p>`
    : "";
  return `<!doctype html><meta charset="utf-8"><style>
  @font-face{font-family:Title;src:url(${fonts.title})}
  @font-face{font-family:Label;src:url(${fonts.text})}
  *{margin:0;box-sizing:border-box}
  body{width:${String(WIDTH)}px;height:${String(HEIGHT)}px;overflow:hidden;background:${bg};color:${ink};position:relative}
  .flower{position:absolute;width:520px;opacity:.38;top:${index % 2 ? "430px" : "60px"};${index % 2 ? "left:-250px" : "right:-250px"}}
  header{position:absolute;inset:0 26px auto;height:206px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding-top:14px}
  h1{font:42px/1.1 Title;letter-spacing:-.8px;text-align:center;text-wrap:balance;white-space:pre-line}
  .paid{font:15px/1 Label;padding:8px 14px;border-radius:99px;background:#ffffffb3}
  .phone{position:absolute;left:50%;top:216px;width:${String(WIDTH + 20)}px;height:${String(HEIGHT + 20)}px;padding:10px;border-radius:70px;background:#17191a;transform-origin:top center;transform:translateX(-50%) scale(${String(ZOOM[screen] ?? 0.735)});box-shadow:0 30px 70px #0b2a1c40}
  .screen{position:relative;width:100%;height:100%;border-radius:60px;overflow:hidden;background:${popup ? "#D8E8DF" : "#F3F2EE"}}
  .screen img{position:absolute;top:${String(STATUS_BAR)}px;left:0;width:100%;display:block}
  .bar{position:absolute;inset:0 0 auto;height:${String(STATUS_BAR)}px;padding:8px 34px 0 50px;display:flex;align-items:center;justify-content:space-between;font:17px Label;color:#1c1c1e}
  .bar svg{height:14px}
  .home{position:absolute;bottom:8px;left:50%;width:140px;height:5px;margin-left:-70px;border-radius:9px;background:#1c1c1e}
  </style><div class="flower">${flower(petal)}</div>
  <header><h1>${escapeHtml(captions[screen])}</h1>${paid}</header>
  <div class="phone"><div class="screen"><img src="${shot}">
  <div class="bar"><span>9:41</span><svg viewBox="0 0 74 14" fill="#1c1c1e"><rect x="0" y="9" width="4" height="5" rx="1"/><rect x="6" y="6" width="4" height="8" rx="1"/><rect x="12" y="3" width="4" height="11" rx="1"/><rect x="18" y="0" width="4" height="14" rx="1"/><rect x="42.5" y=".5" width="27" height="13" rx="4" fill="none" stroke="#1c1c1e" opacity=".4"/><rect x="44.5" y="2.5" width="23" height="9" rx="2.5"/><rect x="71" y="4.5" width="2" height="5" rx="1" opacity=".5"/></svg></div>
  <i class="home"></i></div></div>`;
}

async function main(): Promise<void> {
  const captions = JSON.parse(
    await readFile(join(ROOT, "store/screenshots.json"), "utf8"),
  ) as Record<Lang, Captions>;
  const fonts = {
    title: await font("fraunces/600SemiBold/Fraunces_600SemiBold.ttf"),
    text: await font("inter/600SemiBold/Inter_600SemiBold.ttf"),
  };
  const server = spawn(
    "node",
    ["scripts/grind/serve-static.mjs", "apps/mobile/dist"],
    {
      cwd: ROOT,
      env: { ...process.env, PORT },
      stdio: "ignore",
    },
  );
  const browser = await chromium.launch();
  try {
    await new Promise((done) => setTimeout(done, 1500));
    await rm(OUT, { recursive: true, force: true });
    for (const lang of ["en", "de"] as const) {
      const shots = await capture(browser, lang);
      await mkdir(join(OUT, lang), { recursive: true });
      const page = await browser.newPage({
        viewport: { width: WIDTH, height: HEIGHT },
        deviceScaleFactor: SCALE,
      });
      for (const [i, screen] of SCREENS.entries()) {
        await page.setContent(
          slide(screen, shots.get(screen) ?? "", captions[lang], fonts),
        );
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await page.screenshot({
          path: join(OUT, lang, `${String(i + 1)}-${screen}.png`),
        });
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(`Saved ${String(SCREENS.length * 2)} screenshots in ${OUT}`);
}

await main();
