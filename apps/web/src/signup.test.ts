import { describe, expect, it } from "vitest";
import { answerFor, signUp } from "./signup.js";

describe("sign-up form (AAI-041)", () => {
  const url = "https://list.test/waitlist";
  it("stays off until the endpoint and the privacy policy both exist", () => {
    expect(signUp({}, "en", "/")).toBeNull();
    expect(signUp({ waitlistUrl: url }, "en", "/")).toBeNull();
    expect(signUp({ privacyPath: "/{lang}/privacy/" }, "en", "/")).toBeNull();
    expect(
      signUp({ waitlistUrl: url, privacyPath: "/{lang}/privacy/" }, "de", "/x"),
    ).toEqual({ url, privacyHref: "/x/de/privacy/" });
  });
  it("maps every answer to a message", () => {
    expect([202, 400, 429, 503, 500, 0].map(answerFor)).toEqual([
      "sent",
      "invalid",
      "busy",
      "later",
      "later",
      "later",
    ]);
  });
});
