import listing from "../../../../store/listing.json";
import captions from "../../../../store/screenshots.json";
import { buildStoreConfig } from "../../store.config";
import { PRODUCT_IDS, TERMS_URL } from "../premium/config";

const PRIVACY = "https://example.test/privacy";
const ready = {
  privacy: PRIVACY,
  urls: { support: "https://example.test/support", marketing: null },
};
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

  it("links the terms and the privacy policy, which subscriptions need", () => {
    for (const info of Object.values(buildStoreConfig(ready).apple.info)) {
      expect(info.description).toContain(TERMS_URL);
      expect(info.description).toContain(PRIVACY);
      expect(info.privacyPolicyUrl).toBe(PRIVACY);
    }
  });

  it("takes the name from one place and leaves no placeholder", () => {
    const text = JSON.stringify(buildStoreConfig({ ...ready, name: "Xyzzy" }));
    expect(text).toContain("Xyzzy");
    expect(text).not.toContain("AllergyAI");
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it("refuses to run without a privacy policy or support page", () => {
    expect(() =>
      buildStoreConfig({
        privacy: null,
        urls: { support: null, marketing: null },
      }),
    ).toThrow(/PRIVACY_URL.*urls\.support/);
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

  it("has every screenshot headline in both languages", () => {
    expect(Object.keys(captions.de)).toEqual(Object.keys(captions.en));
  });
});
