// How a video ends and what its caption asks for. Scripts don't write this themselves, so the
// ask is always true today: MARKETING_STAGE says how far the launch is.
//   soon   nothing to sign up for yet: follow us
//   list   the sign-up list is live
//   store  the app is in the App Store
import { FACTS } from "./check.mjs";

export const STAGES = ["soon", "list", "store"];

const NAME = { text: "{{name}}.", voice: "Anter." };
const APP = {
  soon: {
    say: [NAME, { text: "Folg uns, dann weißt du, *wann's losgeht.*" }],
    button: "Folgen",
    note: "Bald fürs iPhone",
    caption:
      "{{name}} ist in Entwicklung, zuerst fürs iPhone. Folg uns, dann erfährst du den Start.",
  },
  list: {
    say: [NAME, { text: "Trag dich ein: *Link im Profil.*" }],
    button: "Link im Profil",
    note: "Bald fürs iPhone",
    caption:
      "Bald fürs iPhone. Trag dich über den Link im Profil ein, dann bekommst du zum Start eine Mail.",
  },
  store: {
    say: [NAME, { text: "Jetzt im *App Store.*" }],
    button: "Link im Profil",
    note: "Fürs iPhone",
    caption: "{{name}} gibt es im App Store. Der Link ist im Profil.",
  },
};
const TIP = {
  say: [{ text: "Speicher dir das." }, { text: "Und folg uns für *mehr.*" }],
  button: "Speichern",
  caption: "Speichern für später, folgen für mehr.",
};

export function sources(script) {
  return [
    ...new Set(
      script.facts.map((id) => FACTS.find((f) => f.id === id)?.source),
    ),
  ].filter(Boolean);
}

export function endScene(script, stage = "soon") {
  const { say, button, note } = script.kind === "app" ? APP[stage] : TIP;
  const from = sources(script);
  return {
    type: "end",
    ground: "green",
    say,
    button,
    small: [
      note,
      from.length ? `Quelle: ${from.join("; ")}` : null,
      "Ersetzt keine ärztliche Abklärung",
      "Stimme: computererzeugt",
    ].filter(Boolean),
  };
}

export function fullCaption(script, stage = "soon") {
  const from = sources(script);
  return [
    script.caption,
    script.kind === "app"
      ? `${APP[stage].caption} Die Auswertung ist kostenpflichtig.`
      : TIP.caption,
    [
      from.length ? `Quelle: ${from.join("; ")}.` : null,
      "Ersetzt keine ärztliche Abklärung.",
    ]
      .filter(Boolean)
      .join(" "),
  ].join("\n\n");
}
