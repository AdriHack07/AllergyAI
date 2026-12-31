import { safeFallbackReport } from "core";
import { err, ok } from "core";
import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import type { Backend, ReportApi, StoredReport } from "../backend";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createGrantedMockConsentStore } from "../consent/mock";
import { createPremiumStore } from "../premium";
import { premiumStore } from "../test-utils/premium";
import ReportScreen from "../../app/report";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const report = safeFallbackReport(
  {
    locale: "en",
    observation_window: {
      start: "2026-01-01T00:00:00Z",
      end: "2026-02-01T00:00:00Z",
    },
    sample_size: 1,
    missing_data: [],
  } as unknown as Parameters<typeof safeFallbackReport>[0],
  { present: false, matched_rules: [] },
);
const stored = (created_at: string): StoredReport => ({ report, created_at });
const PAST = "2020-01-01T00:00:00.000Z";
const FUTURE = "2099-01-01T00:00:00.000Z";

async function open(reports: ReportApi, symptom = "sneezing") {
  const device = createMockBackend(memoryStore());
  await device.createEpisode({
    started_at: new Date().toISOString(),
    timezone: "Europe/Vienna",
    severity: 1,
    duration_minutes: null,
    onset_to_peak_minutes: null,
    symptoms: [symptom],
    exposures: [],
    notes: "",
    location: null,
    context: null,
    red_flag_rules: symptom === "throat_swelling" ? ["swelling"] : [],
  });
  const backend: Backend = { ...device, mode: "supabase", reports };
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale="en"
          backend={backend}
          auth={createMockAuth()}
          consentStore={createGrantedMockConsentStore()}
          premiumStore={premiumStore(true)}
        >
          <Slot />
        </AppProviders>
      ),
      report: ReportScreen,
    },
    { initialUrl: "/report" },
  );
}

const api = (
  latest: StoredReport | null,
  generate: ReportApi["generate"] = () => Promise.resolve(ok(stored(FUTURE))),
): ReportApi => ({
  latest: () => Promise.resolve(ok(latest)),
  generate,
});

describe("Report screen with an account (AAI-029)", () => {
  it("creates a report and shows it", async () => {
    await open(api(null));
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId("report-status")).toBeTruthy();
    expect(screen.getByTestId("report-generate-again")).toBeDisabled();
  });

  it("shows the stored report, open to a new one after new entries", async () => {
    await open(api(stored(PAST)));
    expect(await screen.findByTestId("report-status")).toBeTruthy();
    expect(screen.getByTestId("report-generate-again")).not.toBeDisabled();
  });

  it.each([
    ["rate_limited", "state-reportLimit"],
    ["offline", "state-offline"],
    ["unavailable", "state-reportUnavailable"],
    ["consent_required", "state-consentMissing"],
  ] as const)("says why none was made: %s", async (failure, state) => {
    await open(api(null, () => Promise.resolve(err(failure))));
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId(state)).toBeTruthy();
    expect(screen.queryByTestId("emergency-banner")).toBeNull();
  });

  it("shows the emergency message when a red-flag diary gets no report", async () => {
    await open(
      api(null, () => Promise.resolve(err("unavailable"))),
      "throat_swelling",
    );
    await fireEvent.press(await screen.findByTestId("report-create"));
    expect(await screen.findByTestId("emergency-banner")).toBeTruthy();
  });
});

describe("demo store for the account E2E build", () => {
  it("needs the switch and a stack on this machine", () => {
    const local = "http://127.0.0.1:54321";
    expect(createPremiumStore("supabase", "demo", local).mode).toBe("demo");
    expect(
      createPremiumStore("supabase", "demo", "https://a.supabase.co").mode,
    ).not.toBe("demo");
    expect(createPremiumStore("supabase", undefined, local).mode).not.toBe(
      "demo",
    );
  });
});
