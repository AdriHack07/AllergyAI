import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { demoEpisodes, type DemoEpisode } from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockAuth } from "../auth/mock";
import { createGrantedMockConsentStore } from "../consent/mock";
import type { Backend, EpisodeInput } from "../backend";
import { setReportStore } from "../features/report/store";
import ReportScreen from "../../app/report";
import { premiumStore } from "../test-utils/premium";
import AboutAnalysis, { ABOUT_SECTIONS } from "../../app/about-analysis";

// The report is paid (FLOW-V2.md §6); the locked state is tested at the end.
let premium = premiumStore(true);
jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

beforeEach(() => {
  setReportStore(memoryStore());
  setCheckInStore(createMockCheckInStore(memoryStore()));
});

// The extra demo_key is dropped when the backend validates the episode.
const toInput = (e: DemoEpisode): EpisodeInput => ({
  ...e,
  red_flag_rules: [],
});

async function seeded(count: number) {
  const backend = createMockBackend(memoryStore());
  for (const e of demoEpisodes(new Date(), count))
    await backend.createEpisode(toInput(e), { keepContext: true });
  return backend;
}

async function open(backend: Backend) {
  const auth = createMockAuth();
  const consentStore = createGrantedMockConsentStore();
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          backend={backend}
          auth={auth}
          consentStore={consentStore}
          premiumStore={premium}
        >
          <Slot />
        </AppProviders>
      ),
      report: ReportScreen,
      log: () => null,
      episode: () => null,
      "about-analysis": AboutAnalysis,
    },
    { initialUrl: "/report" },
  );
}

describe("Report tab (AAI-029, demo backend)", () => {
  it("offers to log first when there are no episodes", async () => {
    await open(await seeded(0));
    expect(await screen.findByTestId("state-noEpisodes")).toBeTruthy();
  });

  it("creates a report, then keeps Generate again disabled until episodes change", async () => {
    const backend = await seeded(8);
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId("report-status")).toBeTruthy();
    expect(screen.getByTestId("report-footer")).toBeTruthy();
    const again = screen.getByTestId("report-generate-again");
    expect(again).toBeDisabled();
    expect(
      screen.getByText(/This report already includes all your episodes/),
    ).toBeTruthy();
  });

  it("keeps the last report when the tab is opened again", async () => {
    const backend = await seeded(5);
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    await open(backend);
    expect(await screen.findByTestId("report-status")).toBeTruthy();
    expect(screen.queryByTestId("report-create")).toBeNull();
  });

  it("enables Generate again after a new episode", async () => {
    const backend = await seeded(4);
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    const [extra] = demoEpisodes(new Date(), 1);
    if (!extra) throw new Error("no demo episode");
    await backend.createEpisode(toInput(extra));
    await open(backend);
    const again = await screen.findByTestId("report-generate-again");
    expect(again).toBeEnabled();
    await fireEvent.press(again);
    expect(await screen.findByTestId("report-generate-again")).toBeDisabled();
  });

  it("links every report to About this analysis (AAI-036)", async () => {
    const backend = await seeded(2);
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    await fireEvent.press(await screen.findByTestId("report-about"));
    expect(await screen.findByText("About this analysis")).toBeTruthy();
    for (const key of ABOUT_SECTIONS)
      expect(screen.getByTestId(`about-${key}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("about-back"));
    expect(await screen.findByTestId("report-status")).toBeTruthy();
  });

  it("stays honest on the server build until reports exist there", async () => {
    const backend: Backend = { ...(await seeded(0)), mode: "supabase" };
    await open(backend);
    expect(await screen.findByTestId("state-reportUnavailable")).toBeTruthy();
  });

  it("shows only the locked state without the paid analysis, also for an old report", async () => {
    const backend = await seeded(8);
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    premium = premiumStore(false);
    await open(backend);
    expect(await screen.findByTestId("premium-locked")).toBeTruthy();
    expect(screen.queryByTestId("report-status")).toBeNull();
    expect(screen.queryByTestId("report-create")).toBeNull();
    premium = premiumStore(true);
  });
});
