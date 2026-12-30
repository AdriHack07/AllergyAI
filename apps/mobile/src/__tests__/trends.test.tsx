import { Slot } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import {
  type ContextSnapshot,
  type HomeDays,
  roundLocation,
  valuesOf,
} from "core";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { Backend, EpisodeInput } from "../backend";
import { createMockAuth } from "../auth/mock";
import type { KnownAllergy } from "../profile";
import { createMockProfileStore } from "../profile/mock";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { createGrantedMockConsentStore } from "../consent/mock";
import { Animated, StyleSheet } from "react-native";
import { MIN_EPISODES, MIN_FINE_DAYS } from "../premium/config";
import { premiumStore } from "../test-utils/premium";
import { useReducedMotion } from "../theme/motion";
import TrendsScreen from "../../app/(tabs)/trends";
import TriggerScreen from "../../app/trigger";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

jest.mock("../theme/motion", () => ({
  ...jest.requireActual<typeof import("../theme/motion")>("../theme/motion"),
  useReducedMotion: jest.fn(() => false),
}));

const scales = () =>
  screen
    .getAllByTestId("trend-weekly-bar", {
      includeHiddenElements: true,
    })
    .map((bar) => {
      const style = StyleSheet.flatten(bar.props.style) as {
        transform?: { scaleY?: number; scaleX?: number }[];
      };
      const t = style.transform?.[0];
      return t?.scaleY ?? t?.scaleX;
    });

const ctx = (birch: number): ContextSnapshot => ({
  status: "ok",
  temperature_c: 12,
  humidity_pct: 60,
  wind_kmh: 5,
  precipitation_mm: 0,
  pressure_hpa: 1015,
  pollen_grains_m3: {
    alder: 0,
    birch,
    grass: 0,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 30,
  source: "fixture",
  attribution: "fixture",
});

const daysAgo = (d: number) =>
  new Date(Date.now() - d * 86_400_000).toISOString();

const episode = (over: Partial<EpisodeInput>): EpisodeInput => ({
  location: over.context
    ? { ...roundLocation({ lat: 48.21, lon: 16.37 }), source: "manual_place" }
    : null,
  started_at: daysAgo(1),
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  context: null,
  red_flag_rules: [],
  ...over,
});

const mockHomeDays = jest.fn<Promise<HomeDays | null>, []>();
jest.mock("../features/analysis/homeDays", () => ({
  loadHomeDays: () => mockHomeDays(),
  cachedHomeDays: () => null,
}));

let premium = premiumStore(true);

let checkIns = createMockCheckInStore(memoryStore());
beforeEach(() => {
  checkIns = createMockCheckInStore(memoryStore());
  setCheckInStore(checkIns);
  mockHomeDays.mockResolvedValue(null);
});

async function renderAnalysis(
  backend: Backend,
  locale: "en" | "de" = "en",
  initialUrl = "/trends",
  known: KnownAllergy[] = [],
  hasHome = true,
) {
  const auth = createMockAuth();
  const profileStore = createMockProfileStore(memoryStore());
  await profileStore.save({
    locale,
    units: "metric",
    knownAllergies: known,
    timezone: "Europe/Vienna",
    home: hasHome
      ? { ...roundLocation({ lat: 48.21, lon: 16.37 }), placeName: "Vienna" }
      : null,
  });
  const consentStore = createGrantedMockConsentStore();
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale={locale}
          backend={backend}
          auth={auth}
          consentStore={consentStore}
          premiumStore={premium}
          profileStore={profileStore}
        >
          <Slot />
        </AppProviders>
      ),
      trends: TrendsScreen,
      trigger: TriggerScreen,
      log: () => null,
    },
    { initialUrl },
  );
}

async function seeded() {
  const backend = createMockBackend(memoryStore());
  await backend.createEpisode(episode({ severity: 3, context: ctx(400) }));
  await backend.createEpisode(
    episode({
      severity: 2,
      context: ctx(300),
      started_at: daysAgo(8),
      symptoms: ["cough"],
    }),
  );
  await backend.createEpisode(
    episode({ severity: 1, context: ctx(10), started_at: daysAgo(15) }),
  );
  await backend.createEpisode(
    episode({ severity: 2, context: null, started_at: daysAgo(2) }),
  );
  await renderAnalysis(backend);
}

/** Seven birch days, one quiet day with symptoms, four fine days without birch. */
async function pattern(checkInCount = 4) {
  const backend = createMockBackend(memoryStore());
  for (let i = 0; i < 7; i += 1)
    await backend.createEpisode(
      episode({
        severity: 2,
        context: ctx(300),
        started_at: daysAgo(1 + 2 * i),
        exposures: i < 3 ? [{ category: "outdoors", item: "outdoors" }] : [],
      }),
      { keepContext: true },
    );
  await backend.createEpisode(
    episode({ context: ctx(0), started_at: daysAgo(15) }),
    { keepContext: true },
  );
  for (let i = 0; i < checkInCount; i += 1)
    await checkIns.create(
      {
        checked_at: daysAgo(2 + 2 * i),
        timezone: "Europe/Vienna",
        exposures: [],
        location: null,
      },
      ctx(0),
    );
  return backend;
}

describe("Analysis while locked", () => {
  beforeEach(() => {
    premium = premiumStore(false);
  });

  it("keeps the weekly count and filters but gives no trigger away", async () => {
    await renderAnalysis(await pattern(MIN_FINE_DAYS));
    expect(await screen.findByTestId("premium-locked")).toBeTruthy();
    expect(screen.getByTestId("week-total")).toHaveTextContent("8 episodes");
    const chart = screen.getByTestId("trend-weekly");
    expect(String(chart.props["aria-valuetext"])).toMatch(
      /^Week of .+: \d+ episodes?$/,
    );
    expect(screen.getByTestId("symptom-filter")).toBeTruthy();
    expect(screen.getByText(/^This is not a diagnosis\./)).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(
      /birch|pollen|outdoors|confidence|\d of \d/i,
    );
    expect(screen.queryByTestId("open-report")).toBeNull();
    expect(screen.getByTestId("open-example")).toBeTruthy();
    expect(screen.queryByTestId("context-attribution")).toBeNull();
  });

  it("a direct link to a trigger shows the locked state only", async () => {
    await renderAnalysis(
      await pattern(MIN_FINE_DAYS),
      "en",
      "/trigger?id=pollen.birch",
    );
    expect(await screen.findByTestId("premium-locked")).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/birch|of \d+/i);
  });
});

describe("Progress to the first comparison (AAI-182)", () => {
  it("counts fine days, not taps, before the first symptom", async () => {
    for (const day of [1, 1, 2])
      await checkIns.create({
        checked_at: daysAgo(day),
        timezone: "Europe/Vienna",
        exposures: [],
        location: null,
      });
    await renderAnalysis(
      createMockBackend(memoryStore()),
      "en",
      "/trends",
      [],
      false,
    );
    expect(
      await screen.findByRole("img", {
        name: `Fine days: 2 of ${String(MIN_FINE_DAYS)}`,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("img", {
        name: `Entries with symptoms: 0 of ${String(MIN_EPISODES)}`,
      }),
    ).toBeTruthy();
    expect(screen.queryByTestId("state-noEpisodes")).toBeNull();
    // Without a home these days have no weather to compare.
    expect(screen.getByTestId("progress-home")).toBeTruthy();
  });

  it("is gone once there is enough", async () => {
    premium = premiumStore(true);
    await renderAnalysis(await pattern(MIN_FINE_DAYS));
    expect(await screen.findByTestId("factor-pollen.birch")).toBeTruthy();
    expect(screen.queryByTestId("progress")).toBeNull();
  });
});

describe("Analysis (AAI-074)", () => {
  beforeEach(() => {
    premium = premiumStore(true);
  });

  it("shows entries at once while the air at home is still being looked up", async () => {
    mockHomeDays.mockReturnValue(new Promise(() => undefined));
    const backend = createMockBackend(memoryStore());
    await backend.createEpisode(episode({}));
    await renderAnalysis(backend);
    expect(await screen.findByText("1 episode")).toBeTruthy();
  });

  it("credits the data source once under pollen values and triggers (AAI-024)", async () => {
    await renderAnalysis(await pattern());
    expect(await screen.findByTestId("context-attribution")).toHaveTextContent(
      "Source: fixture",
    );
    await fireEvent.press(screen.getByTestId("factor-pollen.birch"));
    await screen.findByTestId("trigger-band");
    expect(
      screen.getAllByTestId("context-attribution").at(-1),
    ).toHaveTextContent("Source: fixture");
  });

  it("credits nothing when no context value is on screen", async () => {
    const backend = createMockBackend(memoryStore());
    for (let i = 0; i < 3; i += 1)
      await backend.createEpisode(
        episode({
          started_at: daysAgo(1 + i),
          exposures: [{ category: "food", item: "nuts" }],
        }),
      );
    await renderAnalysis(backend, "en", "/trigger?id=food.nuts");
    expect(await screen.findByTestId("trigger-band")).toBeTruthy();
    expect(screen.queryByTestId("context-attribution")).toBeNull();
    await fireEvent.press(screen.getByTestId("screen-back"));
    expect(await screen.findByTestId("week-total")).toBeTruthy();
    expect(screen.queryByTestId("context-attribution")).toBeNull();
  });

  it("shows weekly numbers, and a week's own when it is chosen", async () => {
    await seeded();
    expect(await screen.findByTestId("week-total")).toHaveTextContent(
      "4 episodes",
    );
    const chart = screen.getByTestId("trend-weekly");
    expect(String(chart.props["aria-label"])).toBe(
      "Episodes per week and average Birch pollen",
    );
    expect(chart.props["aria-valuemax"]).toBe(8);
    await fireEvent(chart, "accessibilityAction", {
      nativeEvent: { actionName: "decrement" },
    });
    const picked = screen.getByTestId("trend-weekly");
    expect(String(picked.props["aria-valuetext"])).toMatch(
      /^Week of .+: \d+ episodes?, (Birch pollen: \d+ grains\/m³ on average|no pollen data)$/,
    );
    expect(screen.getByText(/^Week of /)).toBeTruthy();
  });

  it("compares episodes with fine days in counts and names the band", async () => {
    await renderAnalysis(await pattern());
    expect(await screen.findByText("7 of 8 episodes")).toBeTruthy();
    expect(screen.getByText("0 of 4 fine days")).toBeTruthy();
    expect(screen.getByText("Moderate confidence")).toBeTruthy();
    // Fine days never say what was around, so this one can't be judged.
    expect(screen.getByText("3 of 3 episodes")).toBeTruthy();
    expect(screen.getByText("no fine days yet")).toBeTruthy();
    expect(screen.getByText("Not enough evidence")).toBeTruthy();
    expect(screen.getByText(/^This is not a diagnosis\./)).toBeTruthy();
  });

  it("opens with the best supported trigger, and only with one that has evidence (AAI-190)", async () => {
    await renderAnalysis(await pattern());
    const answer = within(await screen.findByTestId("answer"));
    expect(answer.getByText("Birch pollen")).toBeTruthy();
    expect(answer.getByText("7 of 8 episodes")).toBeTruthy();
    expect(answer.getByText("Moderate confidence")).toBeTruthy();
    expect(answer.getByText(/^.+ to .+$/)).toBeTruthy();
    expect(screen.getAllByTestId("factor-pollen.birch")).toHaveLength(1);
    expect(screen.getByText("Other possible triggers")).toBeTruthy();
    expect(screen.queryByTestId("open-example")).toBeNull();
  });

  it("puts no trigger forward while the evidence is too thin (AAI-190)", async () => {
    await renderAnalysis(await pattern(0));
    expect(await screen.findByTestId("factor-pollen.birch")).toBeTruthy();
    expect(screen.queryByTestId("answer")).toBeNull();
    expect(screen.getByTestId("progress")).toBeTruthy();
  });

  it("doesn't say that nothing stood out before there is enough to compare", async () => {
    const backend = createMockBackend(memoryStore());
    await backend.createEpisode(episode({}));
    await renderAnalysis(backend);
    expect(await screen.findByTestId("progress")).toBeTruthy();
    expect(screen.queryByText(/^Nothing stood out/)).toBeNull();
    expect(screen.getAllByText("Possible triggers")).toHaveLength(1);
  });

  it("claims nothing without fine days", async () => {
    await renderAnalysis(await pattern(0));
    expect(await screen.findByText("7 of 8 episodes")).toBeTruthy();
    expect(screen.queryByText(/confidence/)).toBeNull();
  });

  it("filters by symptom and period", async () => {
    await seeded();
    await fireEvent.press(await screen.findByTestId("symptom-filter"));
    await fireEvent.press(screen.getByTestId("trend-symptom-cough"));
    expect(screen.getByTestId("week-total")).toHaveTextContent("1 episode");
    expect(screen.queryByTestId("trend-symptom-cough")).toBeNull();
    await fireEvent.press(screen.getByTestId("weeks-4"));
    expect(screen.getByTestId("trend-weekly").props["aria-valuemax"]).toBe(4);
  });

  it("the detail page gives sample size, dates, counterevidence and overlaps", async () => {
    await renderAnalysis(await pattern());
    await fireEvent.press(await screen.findByTestId("factor-pollen.birch"));
    expect(await screen.findByTestId("trigger-band")).toHaveTextContent(
      /Moderate confidence/,
    );
    expect(
      String(screen.getByTestId("trigger-strength").props["aria-label"]),
    ).toMatch(/Low: A bit · 1 episode; .*High: Bad · 7 episodes$/);
    expect(
      screen.getByText(
        "Birch pollen was also there on 0 of 4 fine days. It was missing in 1 of 8 episodes.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Outdoors \(3 of the same 7\)/)).toBeTruthy();
    expect(
      screen.getByText(
        /^.+ to .+\. Based on 8 episodes and 4 fine days\. Counted from a daily average of 100 grains\/m³\. This may be associated/,
      ),
    ).toBeTruthy();
    expect(screen.getByText(/^This is not a diagnosis\./)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("screen-back"));
    expect(await screen.findByTestId("factor-pollen.birch")).toBeTruthy();
  });

  it("the detail page says when the difference may be coincidence (AAI-150)", async () => {
    const backend = createMockBackend(memoryStore());
    for (let i = 0; i < 5; i += 1)
      await backend.createEpisode(
        episode({
          context: ctx(i < 3 ? 300 : 0),
          started_at: daysAgo(1 + 2 * i),
        }),
        { keepContext: true },
      );
    for (let i = 0; i < 4; i += 1)
      await checkIns.create(
        {
          checked_at: daysAgo(2 + 2 * i),
          timezone: "Europe/Vienna",
          exposures: [],
          location: null,
        },
        ctx(i < 1 ? 300 : 0),
      );
    await renderAnalysis(backend, "en", "/trigger?id=pollen.birch");
    expect(await screen.findByTestId("trigger-band")).toHaveTextContent(
      /Not enough evidence/,
    );
    expect(
      screen.getByText(
        /The difference is still small enough to be coincidence/,
      ),
    ).toBeTruthy();
  });

  it("the detail page says when days without an entry were compared (AAI-151)", async () => {
    // The local date, as the app stores it: the UTC one is a day off just after midnight.
    const day = (n: number) =>
      new Date(daysAgo(n)).toLocaleDateString("en-CA", {
        timeZone: "Europe/Vienna",
      });
    mockHomeDays.mockResolvedValue({
      home: roundLocation({ lat: 48.21, lon: 16.37 }),
      // Two days between the entries on which nothing was logged.
      days: [10, 12].map((n) => ({
        date: day(n),
        values: valuesOf(ctx(0)),
      })),
      source: "fixture",
      attribution: "fixture",
    });
    await renderAnalysis(await pattern(), "en", "/trigger?id=pollen.birch");
    expect(
      await screen.findByText(
        /so 2 days without an entry were compared too\. Some of them may not have been good days\./,
      ),
    ).toBeTruthy();
    expect(screen.getByText("0 of 6 other days")).toBeTruthy();
  });

  it("the detail page says which days were left out, and why less proof was enough (AAI-170)", async () => {
    const backend = await pattern();
    await backend.createEpisode(
      episode({
        context: ctx(0),
        started_at: daysAgo(17),
        exposures: [{ category: "other", item: "cold_or_flu" }],
      }),
      { keepContext: true },
    );
    await checkIns.create(
      {
        checked_at: daysAgo(10),
        timezone: "Europe/Vienna",
        exposures: [{ category: "other", item: "allergy_medicine" }],
        location: null,
      },
      ctx(300),
    );
    await renderAnalysis(backend, "en", "/trigger?id=pollen.birch", [
      "pollen.birch",
    ]);
    const limits = await screen.findByText(/1 day with a cold was left out\./);
    expect(limits).toHaveTextContent(
      /1 fine day with allergy medicine was left out, because medicine can hide symptoms\./,
    );
    expect(limits).toHaveTextContent(/It is on your list of known allergies/);
    expect(screen.getByText("7 of 8 episodes")).toBeTruthy();
    expect(screen.getByText("0 of 4 fine days")).toBeTruthy();
  });

  it("a link to something not in the entries says so", async () => {
    await renderAnalysis(await pattern(), "en", "/trigger?id=pollen.olive");
    expect(await screen.findByTestId("trigger-gone")).toBeTruthy();
  });

  it("is translated", async () => {
    await renderAnalysis(await pattern(), "de");
    expect(await screen.findByText("7 von 8 Episoden")).toBeTruthy();
    expect(screen.getByText("Einschätzung: mittel")).toBeTruthy();
    expect(screen.getByText(/^Das ist keine Diagnose\./)).toBeTruthy();
  });

  it("grows the bars once, not again when the symptom changes", async () => {
    const stagger = jest.spyOn(Animated, "stagger");
    await seeded();
    await screen.findByTestId("trend-weekly");
    await waitFor(() => {
      expect(stagger).toHaveBeenCalledTimes(1);
    });
    await fireEvent.press(screen.getByTestId("symptom-filter"));
    await fireEvent.press(screen.getByTestId("trend-symptom-cough"));
    expect(stagger).toHaveBeenCalledTimes(1);
    stagger.mockRestore();
  });

  it("shows the bars at full size, without animation, with reduced motion", async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    const stagger = jest.spyOn(Animated, "stagger");
    await seeded();
    await screen.findByTestId("trend-weekly");
    // Zero weeks are static stubs with no transform.
    expect(new Set(scales().filter((v) => v !== undefined))).toEqual(
      new Set([1]),
    );
    expect(stagger).not.toHaveBeenCalled();
    stagger.mockRestore();
  });
});
