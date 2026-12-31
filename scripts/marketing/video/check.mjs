// What a script has to pass before it becomes a video, whoever wrote it.
//   node scripts/marketing/video/check.mjs    checks every script in docs/marketing/videos
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findViolations, loadConfig } from "../../check-phrases.mjs";

const ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
export const VIDEOS_DIR = join(ROOT, "docs/marketing/videos");
export const FACTS = JSON.parse(
  readFileSync(join(ROOT, "docs/marketing/facts.json"), "utf8"),
).facts;
const BANNED = loadConfig();

/** The filmed parts of the app and how often a finger taps in each. */
export const CLIPS = { log: 2, history: 1, today: 0, data: 1, analysis: 0 };
/** Drawings for tips (stage.html). */
export const ICONS = [
  "tissue",
  "eye",
  "calendar",
  "catkin",
  "birch",
  "grass",
  "weed",
  "notebook",
  "shower",
  "shirt",
  "laundry",
  "field",
  "city",
  "window",
  "rain",
  "apple",
  "sos",
  "mower",
];
/** A tip helps whoever watches; an app video says what the app is. */
export const KINDS = ["tip", "app"];
export const GROUNDS = ["mint", "yellow", "green"];
export const MAX_WORDS = 75;
export const MAX_LINE = 52;

/** Claims we never make (docs/marketing/README.md), on top of config/banned-phrases.json. */
const NEVER = [
  /kostenlos|gratis|umsonst|gratuit/i,
  /heil(?:t|en|ung|bar)\b|therap|behandl|medikament|tablette|antihistamin|cortison|kortison|nasenspray|hyposensib/i,
  /diagnos|allergietest|garantier|beweis|klinisch|studie/i,
  /findet? (?:es )?heraus|heraus(?:zu)?finden|wissen, worauf|worauf du (?:allergisch )?reagierst/i,
  /\b(?:du|ihr) (?:bist|seid|hast|habt)\b[^.?!]*allerg/i,
  /nie wieder|endlich (?:frei|symptomfrei)|beschwerdefrei|symptomfrei/i,
  /tracking|anonym|verkaufen? (?:keine|nie)/i,
  /\bKI\b|künstliche intelligenz|prognos|vorhersag/i,
  /nutzer(?:innen)? (?:sagen|lieben)|empfohlen von|bewertung|\bnummer eins\b|\bbeste\b/i,
];
/** Statements about these need a fact from facts.json. Questions don't. */
const TERMS =
  /\d+|hasel|erle|birke|esche|gräser|roggen|beifuß|ragweed|ambrosia|platane|olive|jänner|januar|februar|märz|april|\bmai\b|juni|juli|august|september|oktober|november|dezember/gi;

const plain = (s) => s.replaceAll("*", "");
const isDay = (s) => /^(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(s);

/** Everything wrong with a script, in words the writer can act on. */
export function problems(script, date) {
  const out = [];
  const need = (ok, text) => {
    if (!ok) out.push(text);
  };
  if (
    typeof script?.title !== "string" ||
    typeof script.caption !== "string" ||
    !Array.isArray(script.scenes) ||
    !Array.isArray(script.facts) ||
    !script.scenes.every(
      (s) =>
        Array.isArray(s?.say) &&
        s.say.length > 0 &&
        s.say.every((l) => typeof l?.text === "string" && l.text.trim()),
    )
  )
    return ["title, caption, facts and scenes with spoken lines are required"];

  need(isDay(script.from) && isDay(script.until), "from/until must be MM-DD");
  need(script.title.length <= 60, "title: at most 60 characters");
  need(script.caption.length <= 700, "caption: at most 700 characters");
  const { scenes } = script;
  need(scenes.length >= 4 && scenes.length <= 8, "use 4 to 8 scenes");
  need(
    scenes.at(-1).ground !== "green",
    "the last scene can't be green, the ending is",
  );
  need(KINDS.includes(script.kind), "kind must be tip or app");
  const spoken = (list) =>
    list.flatMap((s) => s.say.map((l) => plain(l.text))).join(" ");
  if (script.kind === "tip") {
    need(script.facts.length > 0, "a tip needs a fact with a source");
    need(
      scenes.some((s) => s.type === "tip"),
      "a tip video needs a tip scene",
    );
    need(
      !scenes.some((s) => s.type === "app") &&
        !JSON.stringify(script).includes("{{name}}"),
      "a tip video doesn't show or name the app",
    );
  } else {
    need(
      scenes.some((s) => s.type === "app"),
      "show the app at least once",
    );
    need(
      /(?:wovon|woher|warum|worauf)[^.!?]*\?/i.test(spoken(scenes.slice(0, 2))),
      "say who it is for in the first two scenes: someone who asks wovon, woher, worauf or warum",
    );
    need(
      /\{\{name\}\}/.test(spoken(scenes)) &&
        /allergietagebuch/i.test(spoken(scenes)),
      "say {{name}} and Allergietagebuch out loud",
    );
    need(
      /mögliche auslöser/i.test(spoken(scenes)) &&
        scenes.some((s) => s.clip === "analysis"),
      "show what you get: mögliche Auslöser, with the analysis clip",
    );
  }
  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}`;
    need(
      ["flower", "list", "tip", "app"].includes(s.type),
      `${at}: unknown type`,
    );
    need(GROUNDS.includes(s.ground), `${at}: unknown ground`);
    need(s.ground !== scenes[i - 1]?.ground, `${at}: same ground as before`);
    if (s.type === "app") {
      const known = Object.hasOwn(CLIPS, s.clip);
      need(known, `${at}: unknown clip`);
      need(
        !known || s.taps === CLIPS[s.clip],
        `${at}: taps must be ${CLIPS[s.clip]}`,
      );
      need(
        s.say.length >= (s.taps ?? 0),
        `${at}: one spoken line per tap is needed`,
      );
    } else if (s.type === "tip")
      need(ICONS.includes(s.icon), `${at}: unknown icon`);
    else need([0, 1, 2, 3].includes(s.mood), `${at}: mood must be 0 to 3`);
    need(
      s.action === undefined || (s.action === "sneeze" && s.mood === 2),
      `${at}: only mood 2 can sneeze`,
    );
    need(s.say.length <= 4, `${at}: at most 4 lines`);
    for (const { text } of s.say) {
      need(
        plain(text).length <= MAX_LINE,
        `${at}: "${text}" is longer than ${MAX_LINE} characters`,
      );
      need(text.split("*").length % 2 === 1, `${at}: unpaired * in "${text}"`);
    }
  });
  const lines = scenes.flatMap((s) => s.say.map((l) => plain(l.text)));
  const count = lines.join(" ").split(/\s+/).length;
  need(count <= MAX_WORDS, `${count} spoken words, at most ${MAX_WORDS}`);

  const facts = script.facts.map((id) => FACTS.find((f) => f.id === id));
  need(facts.every(Boolean), "facts: unknown id");
  const known = facts.filter(Boolean);
  if (date)
    for (const f of known)
      need(
        date.slice(5) >= f.from && date.slice(5) <= f.until,
        `fact ${f.id} is out of season`,
      );
  const proof = known.map((f) => f.text.toLowerCase()).join(" ");
  const sentences = [script.title, script.caption, ...lines].flatMap((t) =>
    t.split(/(?<=[.!?:])\s+|\n/),
  );
  for (const sentence of sentences) {
    if (sentence.trim().endsWith("?")) continue;
    // The emergency number is the one number that needs no source.
    if (/\b112\b/.test(sentence)) continue;
    for (const [term] of sentence.matchAll(TERMS))
      need(
        proof.includes(term.toLowerCase()),
        `"${sentence.trim()}": "${term}" isn't backed by a fact you named`,
      );
  }
  const all = [script.title, script.caption, ...lines].join("\n");
  for (const rule of NEVER) {
    const hit = rule.exec(all);
    if (hit) out.push(`never say "${hit[0]}"`);
  }
  for (const v of findViolations(all, BANNED, { scope: "copy" }))
    out.push(`banned phrase "${v.match}"`);
  return out;
}

export function loadScripts(dir = VIDEOS_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let bad = 0;
  for (const script of loadScripts())
    for (const problem of problems(script)) {
      console.error(`${script.id}: ${problem}`);
      bad += 1;
    }
  if (bad) process.exit(1);
  console.log("All scripts pass.");
}
