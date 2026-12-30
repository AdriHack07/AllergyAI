import { Slot } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { err, type ContextSnapshot, roundLocation } from "core";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createOutboxBackend } from "../backend/outbox";
import { createGrantedMockConsentStore } from "../consent/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { Backend, EpisodeInput } from "../backend";
import TimelineScreen from "../../app/(tabs)/timeline";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { premiumStore } from "../test-utils/premium";
import { aqiBand } from "../features/history/aqi";
import { addDays, dayKeyIn } from "../features/history/calendar";
import { createMockProvider } from "providers";
import { createSupabaseBackend } from "../backend/supabase";
import { reduceMotion } from "../test-utils/motion";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const input = (over: Partial<EpisodeInput> = {}): EpisodeInput => ({
  started_at: new Date().toISOString(),
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
  ...over,
});

const ok: ContextSnapshot = {
  status: "ok",
  temperature_c: 14,
  humidity_pct: 52,
  wind_kmh: 12,
  precipitation_mm: 0,
  pressure_hpa: 1016,
  pollen_grains_m3: {
    alder: 5,
    birch: 310,
    grass: 4,
    mugwort: 0,
    olive: 0,
    ragweed: 0,
  },
  pollen_status: "ok",
  european_aqi: 34,
  source: "mock",
  attribution: "Weather data by Open-Meteo.com; CAMS ENSEMBLE",
};

const today = () => dayKeyIn(new Date().toISOString(), DEVICE_ZONE);
const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

async function create(backend: Backend, over: Partial<EpisodeInput> = {}) {
  const r = await backend.createEpisode(
    input({ timezone: DEVICE_ZONE, ...over }),
    { keepContext: true },
  );
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

let checkIns = createMockCheckInStore(memoryStore());
beforeEach(() => {
  checkIns = createMockCheckInStore(memoryStore());
  setCheckInStore(checkIns);
});
afterEach(() => {
  jest.useRealTimers();
});

async function renderApp(
  backend: Backend,
  initialUrl: string,
  locale: "en" | "de" = "en",
  premium = false,
) {
  // History is behind sign-in and consent (AAI-012/013).
  const auth = createMockAuth();
  const consentStore = createGrantedMockConsentStore();
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale={locale}
          backend={backend}
          auth={auth}
          consentStore={consentStore}
          premiumStore={premiumStore(premium)}
        >
          <Slot />
        </AppProviders>
      ),
      timeline: TimelineScreen,
      log: () => null,
    },
    { initialUrl },
  );
}

beforeEach(reduceMotion);

describe("History", () => {
  it.each([
    ["en", "No episodes yet", "Log your first episode"],
    ["de", "Noch keine Einträge", "Ersten Eintrag machen"],
  ] as const)(
    "shows a translated empty state (%s)",
    async (locale, title, cta) => {
      await renderApp(createMockBackend(memoryStore()), "/timeline", locale);
      expect(await screen.findByText(title)).toBeTruthy();
      expect(screen.getByRole("button", { name: cta })).toBeTruthy();
    },
  );

  it("names the pollen type with Premium", async () => {
    const backend = createMockBackend(memoryStore());
    await create(backend, { context: ok });
    await renderApp(backend, "/timeline", "en", true);
    expect(await screen.findByText("Birch pollen")).toBeTruthy();
    expect(screen.getByText("High")).toBeTruthy();
  });

  it("shows the chosen day's entries in full, without opening anything", async () => {
    const backend = createMockBackend(memoryStore());
    await create(backend, {
      severity: 3,
      duration_minutes: 45,
      symptoms: ["sneezing", "itchy_eyes"],
      exposures: [{ category: "outdoors", item: "outdoors" }],
      notes: "Long walk",
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "home",
      },
      context: ok,
      red_flag_rules: ["breathing"],
    });
    await renderApp(backend, "/timeline");
    expect(await screen.findByText("Sneezing, Itchy eyes")).toBeTruthy();
    expect(screen.getByTestId("history-day")).toHaveTextContent("Today");
    expect(screen.getByText(/^Awful, .+, lasted 45 min$/)).toBeTruthy();
    // How high, but not which type: that belongs to the paid analysis.
    expect(screen.getByTestId("context-card")).toHaveTextContent(/HighPollen/);
    expect(screen.queryByText(/Birch|310/)).toBeNull();
    expect(screen.getByText("Air, fair")).toBeTruthy();
    expect(screen.getByText("14 °C")).toBeTruthy();
    expect(screen.getByText("52 % humid")).toBeTruthy();
    expect(screen.getByText("At home, Outdoors")).toBeTruthy();
    expect(screen.getByText("Long walk")).toBeTruthy();
    expect(screen.getByText("⚠ Emergency message shown")).toBeTruthy();
    expect(screen.getByTestId("context-attribution")).toHaveTextContent(
      /Open-Meteo\.com; CAMS ENSEMBLE/,
    );
  });

  it("every day is a button that says its date and state; future days are off", async () => {
    const backend = createMockBackend(memoryStore());
    await create(backend, { severity: 2 });
    await renderApp(backend, "/timeline");
    const day = await screen.findByTestId(`day-${today()}`);
    const spoken = new Intl.DateTimeFormat("en-DE", {
      dateStyle: "full",
      timeZone: "UTC",
    }).format(new Date(`${today()}T00:00:00Z`));
    expect(day.props.accessibilityLabel ?? day.props["aria-label"]).toBe(
      `${spoken}, Bad`,
    );
    await fireEvent.press(screen.getByTestId("history-title"));
    expect(await screen.findByTestId("history-month")).toBeTruthy();
    for (const word of ["Fine", "A bit", "Bad", "Awful"])
      expect(screen.getByText(word)).toBeTruthy();
    expect(screen.getByTestId("history-next")).toBeDisabled();
  });

  it("goes back a week and no further than the first entry", async () => {
    const backend = createMockBackend(memoryStore());
    // Seven calendar days, not 7×24 h: across a clock change that can be eight.
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    await create(backend, {
      symptoms: ["cough"],
      started_at: lastWeek.toISOString(),
    });
    await renderApp(backend, "/timeline");
    expect(await screen.findByText("Nothing logged")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("history-previous"));
    expect(await screen.findByText("Cough")).toBeTruthy();
    expect(screen.getByTestId("history-previous")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("history-next"));
    expect(await screen.findByText("Nothing logged")).toBeTruthy();
  });

  it("fills in a missed fine day of the last week, but no older one", async () => {
    const store = createMockCheckInStore(memoryStore());
    setCheckInStore(store);
    const backend = createMockBackend(memoryStore());
    await create(backend, {
      started_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    });
    await renderApp(backend, "/timeline");
    await fireEvent.press(await screen.findByTestId("history-previous"));
    // A week back: too long ago to remember.
    expect(await screen.findByText("Nothing logged")).toBeTruthy();
    expect(screen.queryByTestId("history-add-fine")).toBeNull();
    await fireEvent.press(screen.getByTestId("history-next"));
    await fireEvent.press(await screen.findByTestId("history-add-fine"));
    expect(await screen.findByText("You felt fine")).toBeTruthy();
    expect(screen.queryByTestId("history-add-fine")).toBeNull();
    const list = await store.list();
    expect(list.ok && list.value).toHaveLength(1);
  });

  it("shows what was around on a fine day", async () => {
    const store = createMockCheckInStore(memoryStore());
    setCheckInStore(store);
    await store.create({
      checked_at: new Date().toISOString(),
      // The device's own, or it is already tomorrow there for some hours a night.
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      exposures: [{ category: "animal", item: "animals" }],
      location: null,
    });
    await renderApp(createMockBackend(memoryStore()), "/timeline");
    expect(await screen.findByText("You felt fine")).toBeTruthy();
    expect(screen.getByText("Animals")).toBeTruthy();
  });

  it("puts an entry on the day it was where it was logged", async () => {
    const backend = createMockBackend(memoryStore());
    // The same instant is a different day on the two sides of the date line.
    const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const west = await create(backend, {
      started_at: at,
      timezone: "Pacific/Pago_Pago",
    });
    const east = await create(backend, {
      started_at: at,
      timezone: "Pacific/Tongatapu",
      symptoms: ["cough"],
    });
    // 24 h apart, so always exactly one day.
    expect(dayKeyIn(at, "Pacific/Tongatapu")).toBe(
      addDays(dayKeyIn(at, "Pacific/Pago_Pago"), 1),
    );
    await renderApp(backend, `/timeline?episode=${west.id}`);
    expect(await screen.findByText("Sneezing")).toBeTruthy();
    expect(screen.queryByTestId(`timeline-item-${east.id}`)).toBeNull();
  });

  it("keeps an entry from further east reachable after travelling west", async () => {
    // Sunday evening here, 31 May; where it was logged it is already Monday, 1 June.
    const now = new Date(2026, 4, 31, 19, 0);
    jest.useFakeTimers({ now });
    const at = new Date(now.getTime() - 30 * 60_000).toISOString();
    expect(dayKeyIn(at, "Pacific/Kiritimati")).toBe("2026-06-01");
    const backend = createMockBackend(memoryStore());
    await create(backend, { started_at: at, timezone: "Pacific/Kiritimati" });
    await renderApp(backend, "/timeline");
    // Still today's page, and the next week can be turned to.
    expect(await screen.findByTestId("history-day")).toHaveTextContent("Today");
    await fireEvent.press(screen.getByTestId("history-next"));
    expect(await screen.findByText("Sneezing")).toBeTruthy();
    expect(screen.getByTestId("history-day")).toHaveTextContent(
      "Monday, 1 June 2026",
    );
    expect(screen.getByTestId("day-2026-06-01")).toBeEnabled();
    expect(screen.getByTestId("day-2026-06-02")).toBeDisabled();
    expect(screen.getByTestId("history-next")).toBeDisabled();
    // The month calendar reaches it too, from May.
    await fireEvent.press(screen.getByTestId("history-previous"));
    await fireEvent.press(screen.getByTestId("history-title"));
    await fireEvent.press(await screen.findByTestId("history-next"));
    expect(screen.getByTestId("day-2026-06-02")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("day-2026-06-01"));
    expect(await screen.findByText("Sneezing")).toBeTruthy();
  });

  it("shows a check-in as a fine day and can delete it", async () => {
    const backend = createMockBackend(memoryStore());
    await checkIns.create({
      checked_at: new Date().toISOString(),
      timezone: DEVICE_ZONE,
      exposures: [],
      location: null,
    });
    await renderApp(backend, "/timeline");
    expect(await screen.findByText("You felt fine")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("entry-options"));
    expect(screen.queryByTestId("episode-edit")).toBeNull();
    await fireEvent.press(screen.getByTestId("episode-delete"));
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    expect(await screen.findByTestId("timeline-empty")).toBeTruthy();
    expect(await checkIns.list()).toEqual({ ok: true, value: [] });
  });

  it("marks entries saved offline as not synced yet (AAI-020)", async () => {
    const offline: Backend = {
      ...createMockBackend(memoryStore()),
      createEpisode: () => Promise.resolve(err("offline")),
      listEpisodes: () => Promise.resolve(err("offline")),
    };
    const outbox = createOutboxBackend(offline, memoryStore());
    expect((await outbox.createEpisode(input())).ok).toBe(true);
    await renderApp(outbox, "/timeline");
    expect(await screen.findByText("⟳ Not synced yet")).toBeTruthy();
  });

  it("shows the offline state when nothing can be loaded (AAI-022)", async () => {
    const offline: Backend = {
      ...createMockBackend(memoryStore()),
      listEpisodes: () => Promise.resolve(err("offline")),
    };
    await renderApp(offline, "/timeline");
    expect(await screen.findByText("You're offline")).toBeTruthy();
  });

  it("says when the server rejected queued entries (AAI-022)", async () => {
    let reply: "offline" | "invalid_input" = "offline";
    const server: Backend = {
      ...createMockBackend(memoryStore()),
      createEpisode: () => Promise.resolve(err(reply)),
    };
    const outbox = createOutboxBackend(server, memoryStore());
    expect((await outbox.createEpisode(input())).ok).toBe(true);
    reply = "invalid_input";
    await outbox.flush();
    await renderApp(outbox, "/timeline");
    expect(await screen.findByTestId("timeline-sync-failed")).toBeTruthy();
    expect(screen.getByText("Some entries weren't sent")).toBeTruthy();
  });

  it("shows an honest error when the backend isn't connected", async () => {
    await renderApp(createSupabaseBackend(null), "/timeline");
    expect(await screen.findByTestId("timeline-error")).toBeTruthy();
  });
});

describe("An entry's options", () => {
  it("keeps the episode on cancel and deletes on confirm", async () => {
    const backend = createMockBackend(memoryStore());
    const created = await create(backend, { notes: "Park" });
    await renderApp(backend, "/timeline");
    expect(await screen.findByText("Park")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("entry-options"));
    await fireEvent.press(screen.getByTestId("episode-delete"));
    expect(
      screen.getByText("Delete this episode? This can't be undone."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("delete-cancel"));
    expect((await backend.getEpisode(created.id)).ok).toBe(true);
    await fireEvent.press(screen.getByTestId("entry-options"));
    await fireEvent.press(screen.getByTestId("episode-delete"));
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    expect(await screen.findByTestId("timeline-empty")).toBeTruthy();
    expect((await backend.getEpisode(created.id)).ok).toBe(false);
  });

  it("says when deleting failed and keeps the entry", async () => {
    const backend: Backend = {
      ...createMockBackend(memoryStore()),
      deleteEpisode: () => Promise.resolve(err("storage_unavailable")),
    };
    await create(backend);
    await renderApp(backend, "/timeline");
    await fireEvent.press(await screen.findByTestId("entry-options"));
    await fireEvent.press(screen.getByTestId("episode-delete"));
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    expect(
      await screen.findByText(/Couldn't delete this episode/),
    ).toBeTruthy();
    expect(screen.getByText("Sneezing")).toBeTruthy();
  });

  it("edits in the logging popup and shows the change", async () => {
    const backend = createMockBackend(memoryStore());
    const created = await create(backend, {
      exposures: [{ category: "food", item: "Cashew nuts" }],
    });
    await renderApp(backend, "/timeline");
    await fireEvent.press(await screen.findByTestId("entry-options"));
    await fireEvent.press(screen.getByTestId("episode-edit"));
    await fireEvent.press(await screen.findByTestId("face-3"));
    await fireEvent.press(screen.getByTestId("sheet-close"));
    expect(await screen.findByText(/^Awful, /)).toBeTruthy();
    const r = await backend.getEpisode(created.id);
    expect(r.ok && r.value.severity).toBe(3);
    // What the popup doesn't edit is kept.
    expect(r.ok && r.value.exposures).toEqual(created.exposures);
  });
});

describe("Editing what is around the time and place", () => {
  it("keeps the exact time and the weather when only the strength changes", async () => {
    const backend = createMockBackend(
      memoryStore(),
      undefined,
      createMockProvider({ mode: "server_error" }),
    );
    const created = await create(backend, {
      started_at: new Date(Date.now() - 1234).toISOString(),
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "home",
      },
      context: ok,
    });
    await renderApp(backend, "/timeline");
    await fireEvent.press(await screen.findByTestId("entry-options"));
    await fireEvent.press(screen.getByTestId("episode-edit"));
    await fireEvent.press(await screen.findByTestId("face-3"));
    await fireEvent.press(screen.getByTestId("add-location"));
    expect(await screen.findByTestId("location-chosen")).toHaveTextContent(
      /At home/,
    );
    await fireEvent.press(screen.getByTestId("part-done"));
    await fireEvent.press(screen.getByTestId("sheet-close"));
    expect(await screen.findByText(/^Awful, /)).toBeTruthy();
    const r = await backend.getEpisode(created.id);
    expect(r.ok && r.value).toMatchObject({
      severity: 3,
      started_at: created.started_at,
      location: created.location,
      context: ok,
    });
  });

  it("shows the weather as soon as it has arrived", async () => {
    const online = createMockProvider();
    let answer = () => {};
    const asked = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const backend = createMockBackend(memoryStore(), undefined, {
      ...online,
      getContext: async (r) => {
        await asked;
        return online.getContext(r);
      },
    });
    const r = await backend.createEpisode(
      input({
        timezone: DEVICE_ZONE,
        location: {
          ...roundLocation({ lat: 48.21, lon: 16.37 }),
          source: "home",
        },
      }),
    );
    expect(r.ok).toBe(true);
    await renderApp(backend, "/timeline");
    expect(await screen.findByText(/aren't loaded yet/)).toBeTruthy();
    await act(async () => {
      answer();
      await backend.contextSettled?.();
    });
    expect(await screen.findByTestId("context-card")).toBeTruthy();
  });
});

describe("Conditions around an entry (AAI-024)", () => {
  const show = async (
    context: ContextSnapshot | null,
    location: EpisodeInput["location"] = {
      ...roundLocation({ lat: 48.21, lon: 16.37 }),
      source: "manual_place",
    },
    locale: "en" | "de" = "en",
  ) => {
    const backend = createMockBackend(memoryStore());
    await create(backend, { context, location });
    await renderApp(backend, "/timeline", locale);
  };

  it("says pollen is out of coverage instead of showing zeros", async () => {
    await show({
      ...ok,
      pollen_grains_m3: null,
      pollen_status: "out_of_coverage",
    });
    expect(await screen.findByTestId("pollen-unavailable")).toBeTruthy();
    expect(screen.queryByText(/Birch/)).toBeNull();
    expect(screen.getByTestId("context-attribution")).toBeTruthy();
  });

  it.each([
    [
      { status: "unavailable", reason: "provider_unavailable" },
      undefined,
      /couldn't be loaded/,
    ],
    [null, null, /No location was saved/],
  ] as [ContextSnapshot | null, null | undefined, RegExp][])(
    "gives the reason when there is nothing to show (%#)",
    async (context, location, text) => {
      await show(context, location);
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.queryByText(/°C|Pollen|Air,/)).toBeNull();
      expect(screen.queryByTestId("context-attribution")).toBeNull();
    },
  );

  it("is translated", async () => {
    await show(ok, undefined, "de");
    expect(await screen.findByText("Hoch")).toBeTruthy();
    expect(screen.getByText("52 % Feuchte")).toBeTruthy();
  });

  it("maps AQI to EEA bands", () => {
    expect([10, 20, 35, 55, 75, 95, 140].map(aqiBand)).toEqual([
      "good",
      "good",
      "fair",
      "moderate",
      "poor",
      "veryPoor",
      "extremelyPoor",
    ]);
  });
});
