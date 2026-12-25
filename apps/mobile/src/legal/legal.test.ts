import { legalUrl } from ".";

describe("legal links", () => {
  it("follow the app's language and tolerate a trailing slash", () => {
    expect(legalUrl("privacy", "de-AT", "https://example.test/app/")).toBe(
      "https://example.test/app/de/privacy/",
    );
    expect(legalUrl("imprint", "en", "https://example.test")).toBe(
      "https://example.test/en/imprint/",
    );
  });

  it("are absent while no site is set", () => {
    expect(legalUrl("privacy", "en", null)).toBeNull();
  });
});
