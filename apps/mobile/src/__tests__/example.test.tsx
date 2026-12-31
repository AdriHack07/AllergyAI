import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { exampleAnalysis } from "../features/analysis/example";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

describe("sample analysis (AAI-191)", () => {
  it("opens from Welcome before consent, marked as made up, with its limits", async () => {
    await renderRouter("./app", { initialUrl: "/onboarding" });
    await fireEvent.press(await screen.findByTestId("open-example"));
    expect(
      await screen.findByRole("header", { name: "A sample analysis" }),
    ).toBeTruthy();
    expect(screen.getByText("Example")).toBeTruthy();
    expect(screen.getByText(/^Made-up entries, not yours\./)).toBeTruthy();
    expect(screen.getByText("Birch pollen")).toBeTruthy();
    expect(screen.getByText("What speaks against it")).toBeTruthy();
    expect(screen.getByText(/^This is not a diagnosis\./)).toBeTruthy();
    // Nothing behind the card: there is no page about made-up entries.
    expect(screen.queryByTestId("factor-pollen.birch")).toBeNull();
  });

  it("shows counts on both sides and never more than moderate confidence", () => {
    const [first] = exampleAnalysis().result.factors;
    expect(first).toMatchObject({ triggerId: "pollen.birch" });
    expect(first?.band).toBe("moderate");
    expect(first?.otherDays.with).toBeGreaterThan(0);
    expect(first?.episodes.with).toBeLessThan(first?.episodes.known ?? 0);
  });
});
