import { Slot } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import { safeFallbackReport } from "core";
import config from "../../../../config/red-flags.json";
import LogScreen from "../../app/(tabs)/log";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import { ReportView } from "../features/report/ReportView";
import { createMockProfileStore } from "../profile/mock";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

// AAI-018: the shown banner says what config/red-flags.json says and nothing else.
function expectLockedText(locale: "en" | "de") {
  const shown = within(screen.getByTestId("emergency-banner"))
    .getAllByText(/./, { includeHiddenElements: true })
    .map((node) => node.props.children as unknown);
  const dial = config.emergency_number.AT.split("/")[0]?.trim() ?? "";
  expect(shown).toEqual([
    "⚠",
    config.message[locale].replace(
      "{emergency_number}",
      config.emergency_number.AT,
    ),
    `☎ ${dial}`,
  ]);
}

describe.each(["en", "de"] as const)("emergency banner text (%s)", (locale) => {
  it("is the configured message at logging time", async () => {
    await renderRouter(
      {
        _layout: () => (
          <AppProviders
            locale={locale}
            backend={createMockBackend(memoryStore())}
            auth={createMockAuth()}
            profileStore={createMockProfileStore(memoryStore())}
          >
            <Slot />
          </AppProviders>
        ),
        log: LogScreen,
      },
      { initialUrl: "/log" },
    );
    for (const id of ["face-2", "symptom-other", "symptom-throat_swelling"])
      await fireEvent.press(await screen.findByTestId(id));
    expectLockedText(locale);
  });

  it("is the configured message on the report", async () => {
    const window = {
      start: "2026-09-01T00:00:00Z",
      end: "2026-11-30T00:00:00Z",
    };
    const report = safeFallbackReport(
      {
        feature_version: "features-1",
        feature_hash: "x",
        locale,
        observation_window: window,
        sample_size: 1,
        candidates: [],
        missing_data: [],
      },
      { present: true, matched_rules: ["throat_swelling"] },
    );
    await renderRouter(
      {
        index: () => (
          <AppProviders
            locale={locale}
            backend={createMockBackend(memoryStore())}
          >
            <ReportView
              report={report}
              episodeLabel={() => null}
              onOpenEpisode={() => undefined}
              onOpenAbout={() => undefined}
            />
          </AppProviders>
        ),
      },
      { initialUrl: "/" },
    );
    expectLockedText(locale);
  });
});
