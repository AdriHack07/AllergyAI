// App Store Connect texts, age rating and screenshots for `eas metadata:push`
// (docs/APP-STORE.md). Texts: store/listing.json. Name: expo.name in app.json.
const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const appJson = require("./app.json");
const listing = require("../../store/listing.json");

const LOCALES = { en: "en-US", de: "de-DE" };
const SCREENS = ["today", "log", "history", "analysis", "trigger", "data"];
const TERMS_URL =
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/";

/** The app and the store must link the same policy, so it is read from the app's code. */
function privacyUrl() {
  const source = readFileSync(join(__dirname, "src/premium/config.ts"), "utf8");
  return /PRIVACY_URL[^=]*=\s*"([^"]+)"/.exec(source)?.[1] ?? null;
}

function buildStoreConfig({
  name = appJson.expo.name,
  privacy = privacyUrl(),
  urls = listing.urls,
} = {}) {
  const missing = [
    !privacy && "PRIVACY_URL in src/premium/config.ts",
    !urls.support && "urls.support in store/listing.json",
  ].filter(Boolean);
  if (missing.length > 0)
    throw new Error(`Store listing is not ready: set ${missing.join(" and ")}`);

  const fill = (text) =>
    text
      .replaceAll("{name}", name)
      .replaceAll("{terms}", TERMS_URL)
      .replaceAll("{privacy}", privacy);

  const info = {};
  for (const [lang, locale] of Object.entries(LOCALES)) {
    const t = listing[lang];
    // Drawn by `pnpm store:screenshots`; git-ignored, so they can be absent.
    const shots = SCREENS.map(
      (s, i) => `store-screenshots/${lang}/${String(i + 1)}-${s}.png`,
    ).filter((path) => existsSync(join(__dirname, path)));
    info[locale] = {
      title: name,
      subtitle: t.subtitle,
      promoText: t.promo,
      description: fill(t.description.join("\n\n")),
      keywords: t.keywords,
      privacyPolicyUrl: privacy,
      supportUrl: urls.support,
      ...(urls.marketing && { marketingUrl: urls.marketing }),
      // Apple's 6.7 inch slot also takes the 6.9 inch size (1320 x 2868).
      ...(shots.length === SCREENS.length && {
        screenshots: { APP_IPHONE_67: shots },
      }),
    };
  }

  return {
    configVersion: 0,
    apple: {
      version: appJson.expo.version,
      categories: ["HEALTH_AND_FITNESS"],
      info,
      // Adrien presses the release button after approval.
      release: { automaticRelease: false },
      advisory: {
        medicalOrTreatmentInformation: "INFREQUENT_OR_MILD",
        healthOrWellnessTopics: true,
        alcoholTobaccoOrDrugUseOrReferences: "NONE",
        contests: "NONE",
        gamblingSimulated: "NONE",
        horrorOrFearThemes: "NONE",
        matureOrSuggestiveThemes: "NONE",
        profanityOrCrudeHumor: "NONE",
        sexualContentGraphicAndNudity: "NONE",
        sexualContentOrNudity: "NONE",
        violenceCartoonOrFantasy: "NONE",
        violenceRealistic: "NONE",
        violenceRealisticProlongedGraphicOrSadistic: "NONE",
        gunsOrOtherWeapons: "NONE",
        gambling: false,
        unrestrictedWebAccess: false,
        advertising: false,
        lootBox: false,
        messagingAndChat: false,
        parentalControls: false,
        ageAssurance: false,
        userGeneratedContent: false,
        kidsAgeBand: null,
        ageRatingOverride: "NONE",
        koreaAgeRatingOverride: "NONE",
      },
    },
  };
}

// A function, so reading the module never fails while a link is still missing.
module.exports = () => buildStoreConfig();
module.exports.buildStoreConfig = buildStoreConfig;
