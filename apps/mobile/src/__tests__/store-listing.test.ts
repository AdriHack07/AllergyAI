import listing from "../../../../store/listing.json";
import captions from "../../../../store/screenshots.json";
import { buildStoreConfig } from "../../store.config";
import { legalUrl } from "../legal";
import {
  MIN_EPISODES,
  MIN_FINE_DAYS,
  PRODUCT_IDS,
  TERMS_URL,
} from "../premium/config";

const ready = { site: "https://example.test/app/" };
const LANGS = ["en", "de"] as const;

/** Apple's limits, so nothing is cut or refused on upload (docs/APP-STORE.md). */
describe("store listing", () => {
  it.each(["en-US", "de-DE"] as const)("%s fits Apple's limits", (locale) => {
    const info = buildStoreConfig(ready).apple.info[locale];
    expect(info.title.length).toBeLessThanOrEqual(30);
    expect(info.subtitle.length).toBeLessThanOrEqual(30);
    expect(info.promoText.length).toBeLessThanOrEqual(170);
    expect(info.keywords.join(",").length).toBeLessThanOrEqual(100);
    expect(info.description.length).toBeLessThanOrEqual(4000);
  });

  it("links the terms and the policy in the same language", () => {
    for (const lang of LANGS) {
      const info =
        buildStoreConfig(ready).apple.info[lang === "de" ? "de-DE" : "en-US"];
      const privacy = legalUrl("privacy", lang, ready.site);
      expect(info.privacyPolicyUrl).toBe(privacy);
      expect(info.description).toContain(privacy);
      expect(info.description).toContain(TERMS_URL);
      expect(info.supportUrl).toBe(legalUrl("imprint", lang, ready.site));
    }
  });

  it("takes the name from one place and leaves no placeholder", () => {
    const text = JSON.stringify(buildStoreConfig({ ...ready, name: "Xyzzy" }));
    expect(text).toContain("Xyzzy");
    expect(text).not.toContain("AllergyAI");
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it("refuses to run before the legal pages are online", () => {
    expect(() => buildStoreConfig({ site: null })).toThrow(/site\.json/);
  });

  it("describes exactly the products the app sells", () => {
    const { group, ...products } = listing.products;
    expect(Object.keys(products).sort()).toEqual(
      Object.values(PRODUCT_IDS).sort(),
    );
    for (const product of Object.values(products))
      for (const lang of LANGS) {
        expect(product[lang].name.length).toBeLessThanOrEqual(30);
        expect(product[lang].description.length).toBeLessThanOrEqual(45);
        expect(group[lang]).toBe("Premium");
      }
  });

  it("tells App Review how many entries a single report needs", () => {
    expect(listing.review).toContain(
      `${String(MIN_EPISODES)} entries with symptoms and ${String(MIN_FINE_DAYS)} fine check-ins`,
    );
  });

  it("has every screenshot headline in both languages", () => {
    expect(Object.keys(captions.de)).toEqual(Object.keys(captions.en));
  });
});
