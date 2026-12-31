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
export const CLIPS = { log: 2, history: 1, today: 0, data: 1 };
export const GROUNDS = ["mint", "yellow", "green"];
export const MAX_WORDS = 75;
export const MAX_LINE = 52;
/** Every video ends the same way. The voice line spells the name as it sounds. */
export const ENDING = {
  type: "end",
  ground: "green",
  say: [{ text: "{{name}}.", voice: "Anter." }, { text: "Bald fürs iPhone." }],
};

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
  need(scenes.length >= 5 && scenes.length <= 9, "use 5 to 9 scenes");
  need(
    JSON.stringify(scenes.at(-1)) === JSON.stringify(ENDING),
    "the last scene must be the fixed ending",
  );
  need(
    scenes.some((s) => s.type === "app"),
    "show the app at least once",
  );
  scenes.slice(0, -1).forEach((s, i) => {
    const at = `scene ${i + 1}`;
    need(["flower", "list", "app"].includes(s.type), `${at}: unknown type`);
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
    } else need([0, 1, 2, 3].includes(s.mood), `${at}: mood must be 0 to 3`);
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
  for (const f of known) {
    need(
      script.caption.includes(f.source.split(",")[0]),
      `caption: name the source "${f.source}"`,
    );
    if (date)
      need(
        date.slice(5) >= f.from && date.slice(5) <= f.until,
        `fact ${f.id} is out of season`,
      );
  }
  const proof = known.map((f) => f.text.toLowerCase()).join(" ");
  const sentences = [script.title, script.caption, ...lines].flatMap((t) =>
    t.split(/(?<=[.!?:])\s+|\n/),
  );
  for (const sentence of sentences) {
    if (sentence.trim().endsWith("?")) continue;
    if (/^(?:quellen?|daten):?/i.test(sentence.trim())) continue;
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
