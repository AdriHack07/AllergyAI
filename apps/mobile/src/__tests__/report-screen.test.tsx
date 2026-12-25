import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { Slot } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { demoCheckIns, demoEpisodes, type DemoEpisode } from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockAuth } from "../auth/mock";
import { createGrantedMockConsentStore } from "../consent/mock";
import type { Backend, EpisodeInput } from "../backend";
import { setReportStore } from "../features/report/store";
import Paywall from "../../app/paywall";
import ReportScreen from "../../app/report";
import { premiumStore } from "../test-utils/premium";
import AboutAnalysis, { ABOUT_SECTIONS } from "../../app/about-analysis";

// The report is paid (FLOW-V2.md §6); the locked state is tested at the end.
let premium = premiumStore(true);
jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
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
      paywall: Paywall,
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

  it("credits the data source under measured triggers (AAI-024)", async () => {
    await open(await seeded(8));
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId("context-attribution")).toHaveTextContent(
      /^Source: .*Open-Meteo\.com/,
    );
  });

  it("credits nothing when the report shows no measured trigger", async () => {
    const backend = createMockBackend(memoryStore());
    for (const e of demoEpisodes(new Date(), 4))
      await backend.createEpisode({ ...toInput(e), context: null });
    await open(backend);
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId("report-status")).toBeTruthy();
    expect(screen.queryByTestId("context-attribution")).toBeNull();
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
    await fireEvent.press(screen.getByTestId("screen-back"));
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

  describe("single report (D40)", () => {
    const fineDays = async (n: number) => {
      const store = createMockCheckInStore(memoryStore());
      setCheckInStore(store);
      for (const c of demoCheckIns(new Date()).slice(0, n))
        await store.create(c);
    };
    beforeEach(() => {
      premium = premiumStore(false);
    });
    afterEach(() => {
      premium = premiumStore(true);
    });

    it("is bought once, created once, and stays readable", async () => {
      await fineDays(8);
      const backend = await seeded(10);
      await open(backend);
      await fireEvent.press(await screen.findByTestId("premium-open"));
      await waitFor(() => {
        expect(screen.getByTestId("plan-report")).toBeEnabled();
      });
      await fireEvent.press(screen.getByTestId("plan-report"));
      expect(screen.getByTestId("paywall-terms")).toHaveTextContent(
        /^€5\.00 once, no subscription/,
      );
      await fireEvent.press(screen.getByTestId("paywall-buy"));
      await fireEvent.press(await screen.findByTestId("report-create"));
      expect(await screen.findByTestId("report-status")).toBeTruthy();
      expect(await premium.reportCredits()).toEqual({ ok: true, value: 0 });

      // Something new was logged: another report has to be paid for.
      const [extra] = demoEpisodes(new Date(), 1);
      if (!extra) throw new Error("no demo episode");
      await backend.createEpisode(toInput(extra));
      await open(backend);
      expect(await screen.findByTestId("report-status")).toBeTruthy();
      await fireEvent.press(await screen.findByText("Get a new report"));
      expect(await screen.findByTestId("paywall-buy")).toBeTruthy();
    });

    it("keeps the paid report when it can't be saved", async () => {
      await premium.buy("report");
      setReportStore({
        ...memoryStore(),
        setItem: () => {
          throw new Error("full");
        },
      });
      await open(await seeded(5));
      await fireEvent.press(await screen.findByTestId("report-create"));
      expect(await screen.findByTestId("report-status")).toBeTruthy();
      expect(await premium.reportCredits()).toEqual({ ok: true, value: 1 });
    });

    it("doesn't lock a bought report after a subscription ends", async () => {
      await premium.buy("report");
      const backend = await seeded(5);
      await open(backend);
      await fireEvent.press(await screen.findByTestId("report-create"));
      await premium.buy("yearly");
      const [extra] = demoEpisodes(new Date(), 1);
      if (!extra) throw new Error("no demo episode");
      await backend.createEpisode(toInput(extra));
      await open(backend);
      await fireEvent.press(await screen.findByTestId("report-generate-again"));
      await premium.manage();
      await open(backend);
      expect(await screen.findByTestId("report-status")).toBeTruthy();
    });
  });
});
