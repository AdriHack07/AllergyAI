import { Slot } from "expo-router";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { err, roundLocation } from "core";
import LogScreen, { greetingKey } from "../../app/(tabs)/log";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import type { Backend, EpisodeInput } from "../backend";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { createMockProfileStore } from "../profile/mock";
import { watchAppState } from "../test-utils/appState";
import { reduceMotion } from "../test-utils/motion";
import { setUsage } from "../usage";
import { createUsage, USAGE_KEY } from "../usage/store";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "DE" }]),
}));

async function renderLog(
  backend: Backend,
  locale: "en" | "de" = "en",
  home: string | null = null,
  url = "/log",
) {
  const profileStore = createMockProfileStore(memoryStore());
  if (home !== null)
    await profileStore.save({
      locale,
      units: "metric",
      timezone: "Europe/Vienna",
      home: { ...roundLocation({ lat: 48.21, lon: 16.37 }), placeName: home },
    });
  await renderRouter(
    {
      _layout: () => (
        <AppProviders
          locale={locale}
          backend={backend}
          auth={createMockAuth()}
          profileStore={profileStore}
        >
          <Slot />
        </AppProviders>
      ),
      log: LogScreen,
    },
    { initialUrl: url },
  );
}

const press = async (id: string) =>
  fireEvent.press(await screen.findByTestId(id));
const stored = async (backend: Backend) => {
  const r = await backend.listEpisodes();
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const episode = (patch: Partial<EpisodeInput> = {}): EpisodeInput => ({
  started_at: new Date(Date.now() - 45 * 60_000).toISOString(),
  timezone: "Europe/Vienna",
  severity: 2,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
  ...patch,
});

let checkIns = createMockCheckInStore(memoryStore());
beforeEach(() => {
  reduceMotion();
  checkIns = createMockCheckInStore(memoryStore());
  setCheckInStore(checkIns);
});
afterEach(() => {
  jest.useRealTimers();
});
afterAll(() => {
  setCheckInStore(null);
});

describe("Today", () => {
  it("logs an episode with two taps: a face and a symptom", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend, "en", "Vienna");
    await press("face-2");
    await press("symptom-sneezing");
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(screen.queryByTestId("emergency-banner")).toBeNull();
    const list = await stored(backend);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      symptoms: ["sneezing"],
      severity: 2,
      location: {
        ...roundLocation({ lat: 48.21, lon: 16.37 }),
        source: "home",
      },
    });
  });

  it("keeps quick taps in one episode", async () => {
    const backend = createMockBackend(memoryStore());
    const create = jest.spyOn(backend, "createEpisode");
    await renderLog(backend);
    await press("face-1");
    await press("symptom-sneezing");
    await press("symptom-itchy_eyes");
    await press("symptom-runny_nose");
    await press("symptom-sneezing");
    await press("sheet-close");
    expect(await screen.findByText("Feel better soon")).toBeTruthy();
    const list = await stored(backend);
    expect(create).toHaveBeenCalledTimes(1);
    expect(list.map((e) => e.symptoms)).toEqual([["itchy_eyes", "runny_nose"]]);
  });

  it("removes the entry when its last symptom is taken back", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await press("face-1");
    await press("symptom-sneezing");
    await screen.findByText("Saved");
    await press("symptom-sneezing");
    expect(await screen.findByText("What's bugging you?")).toBeTruthy();
    await press("sheet-close");
    expect(await screen.findByText("How are you feeling?")).toBeTruthy();
    expect(await stored(backend)).toEqual([]);
  });

  it.each([
    ["en", /call 112 or go to the nearest emergency/],
    ["de", /Notaufnahme/],
  ] as const)(
    "shows the emergency message at once and first for throat swelling (%s)",
    async (locale, message) => {
      const backend = createMockBackend(memoryStore());
      // The message must not wait for the save.
      jest
        .spyOn(backend, "createEpisode")
        .mockReturnValue(new Promise(() => undefined));
      await renderLog(backend, locale);
      await press("face-2");
      await press("symptom-other");
      await press("symptom-throat_swelling");
      expect(screen.getByTestId("emergency-banner")).toBeTruthy();
      expect(screen.getByText(message)).toBeTruthy();
      const tree = JSON.stringify(screen.toJSON());
      const sheet = tree.indexOf('"log-sheet"');
      const banner = tree.indexOf('"emergency-banner"', sheet);
      expect(sheet).toBeGreaterThan(-1);
      expect(banner).toBeGreaterThan(sheet);
      expect(banner).toBeLessThan(tree.indexOf('"heading"', sheet));
    },
  );

  it.each([
    ["en", "Trouble breathing or swelling?"],
    ["de", "Atemnot oder Schwellung?"],
  ] as const)(
    "offers the emergency message at Awful only, without storing anything (%s)",
    async (locale, label) => {
      const backend = createMockBackend(memoryStore());
      await renderLog(backend, locale);
      await press("face-2");
      expect(screen.queryByTestId("ask-help")).toBeNull();
      // The popup's own Awful face; Today's is behind it.
      const awful = screen.getAllByTestId("face-3").at(-1);
      if (!awful) throw new Error("no Awful face in the popup");
      await fireEvent.press(awful);
      expect(await screen.findByText(label)).toBeTruthy();
      await press("ask-help");
      expect(screen.getByTestId("emergency-banner")).toBeTruthy();
      expect(screen.queryByTestId("ask-help")).toBeNull();
      expect(await stored(backend)).toEqual([]);
    },
  );

  it("checks a German note for red flags and keeps the message on Today", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend, "de");
    await press("face-2");
    await press("symptom-other");
    await press("symptom-hives");
    await press("add-note");
    await fireEvent.changeText(
      screen.getByTestId("notes"),
      "Nach dem Wespenstich bin ich kurz ohnmächtig geworden",
    );
    await press("part-done");
    expect(screen.getByTestId("emergency-banner")).toBeTruthy();
    await press("sheet-close");
    await screen.findByTestId("ongoing");
    expect(screen.getByTestId("emergency-banner")).toBeTruthy();
    expect((await stored(backend))[0]?.red_flag).toBe(true);
  });

  it("says when a save failed and saves the same choices on retry", async () => {
    const backend = createMockBackend(memoryStore());
    jest
      .spyOn(backend, "createEpisode")
      .mockResolvedValueOnce(err("storage_unavailable"));
    await renderLog(backend);
    await press("face-3");
    await press("symptom-sneezing");
    expect(await screen.findByText(/Couldn't save this episode/)).toBeTruthy();
    expect(screen.getByTestId("symptom-sneezing")).toBeChecked();
    await press("save-retry");
    expect(await screen.findByText("Saved")).toBeTruthy();
    expect(await stored(backend)).toHaveLength(1);
  });

  it("adds place, time, duration and note to the saved episode", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await press("face-2");
    await press("symptom-itchy_eyes");
    await press("add-location");
    await press("exposure-animals");
    await press("part-done");
    await press("add-time");
    await press("earlier-120");
    await press("duration-60");
    await press("part-done");
    await press("add-note");
    await fireEvent.changeText(
      screen.getByTestId("notes"),
      "Visited a friend with a cat",
    );
    await press("part-done");
    await press("sheet-close");
    await screen.findByText("Feel better soon");
    const [e] = await stored(backend);
    expect(e).toMatchObject({
      duration_minutes: 60,
      notes: "Visited a friend with a cat",
      exposures: [{ category: "animal", item: "animals" }],
    });
    const ago = Date.now() - Date.parse(e?.started_at ?? "");
    expect(Math.round(ago / 60_000)).toBe(120);
  });

  it("takes the start time from the iPhone's own date picker", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend, "de");
    await press("face-1");
    await press("symptom-sneezing");
    await press("add-time");
    const picker = await screen.findByTestId("custom-start");
    // The picker offers nothing still to come.
    expect(picker.props.maximumDate).toBeLessThanOrEqual(Date.now());
    const at = new Date(Date.now() - 26 * 3600_000);
    at.setSeconds(0, 0);
    await fireEvent(picker, "onChange", {
      nativeEvent: { timestamp: at.getTime(), utcOffset: 0 },
    });
    await press("part-done");
    await press("sheet-close");
    await screen.findByText("Gute Besserung");
    expect((await stored(backend))[0]?.started_at).toBe(at.toISOString());
  });

  it("ends an ongoing episode with its duration", async () => {
    const backend = createMockBackend(memoryStore());
    await backend.createEpisode(episode());
    await renderLog(backend);
    await press("ongoing-end");
    expect(await screen.findByText("Glad it passed")).toBeTruthy();
    expect((await stored(backend))[0]?.duration_minutes).toBe(45);
    await waitFor(() => {
      expect(screen.queryByTestId("ongoing")).toBeNull();
    });
  });

  it("keeps an edit when what was around is answered after it", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await press("face-1");
    await press("symptom-sneezing");
    await press("sheet-close");
    await press("ongoing-open");
    await press("symptom-itchy_eyes");
    await press("sheet-close");
    await screen.findByText(/Sneezing, Itchy eyes/);
    await press("around-animals");
    expect((await stored(backend))[0]).toMatchObject({
      symptoms: ["sneezing", "itchy_eyes"],
      exposures: [{ category: "animal", item: "animals" }],
    });
  });

  it("carries what was around over when a symptom corrects Fine", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await press("face-0");
    await press("around-animals");
    await press("face-2");
    await press("symptom-sneezing");
    await press("sheet-close");
    await screen.findByText("Feel better soon");
    expect((await stored(backend))[0]).toMatchObject({
      exposures: [{ category: "animal", item: "animals" }],
      exposures_noted: true,
    });
    const list = await checkIns.list();
    expect(list.ok && list.value).toEqual([]);
  });

  it("keeps the last symptom of an entry that is only edited", async () => {
    const backend = createMockBackend(memoryStore());
    await backend.createEpisode(episode());
    await renderLog(backend);
    await press("ongoing-open");
    await press("symptom-sneezing");
    expect(screen.getByText(/Keep at least one symptom/)).toBeTruthy();
    expect((await stored(backend))[0]?.symptoms).toEqual(["sneezing"]);
  });

  it("saves a check-in with one tap on Fine and takes it back with another", async () => {
    await renderLog(createMockBackend(memoryStore()));
    await press("face-0");
    expect(await screen.findByText("Lovely. Enjoy it!")).toBeTruthy();
    let list = await checkIns.list();
    expect(list.ok && list.value).toHaveLength(1);
    await press("face-0");
    expect(await screen.findByText("How are you feeling?")).toBeTruthy();
    list = await checkIns.list();
    expect(list.ok && list.value).toEqual([]);
  });

  it("starts afresh the next day: Fine is a new check-in, the old one stays", async () => {
    const leaveAndReturn = watchAppState();
    await renderLog(createMockBackend(memoryStore()));
    await press("face-0");
    expect(await screen.findByText("Lovely. Enjoy it!")).toBeTruthy();
    // A look at another app doesn't end the visit.
    await leaveAndReturn();
    expect(screen.getByText("Lovely. Enjoy it!")).toBeTruthy();

    // renderRouter turns fake timers on.
    jest.setSystemTime(Date.now() + 20 * 3_600_000);
    await leaveAndReturn();
    expect(await screen.findByText("How are you feeling?")).toBeTruthy();
    await press("face-0");
    expect(await screen.findByText("Lovely. Enjoy it!")).toBeTruthy();
    const list = await checkIns.list();
    expect(list.ok && list.value).toHaveLength(2);
  });

  it("opens the popup with the face that was tapped in the widget", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend, "en", null, "/log?level=3");
    await press("symptom-sneezing");
    // Closing forgets the widget's face, so the popup stays closed.
    await press("sheet-close");
    expect(await screen.findByTestId("around")).toBeTruthy();
    expect(screen.queryByTestId("symptom-sneezing")).toBeNull();
    expect((await stored(backend))[0]?.severity).toBe(3);
  });

  it("asks what was around only after saving, and stores the answer (AAI-152)", async () => {
    await renderLog(createMockBackend(memoryStore()));
    await screen.findByTestId("face-0");
    expect(screen.queryByTestId("around")).toBeNull();
    await press("face-0");
    const only = async () => {
      const list = await checkIns.list();
      return list.ok ? list.value[0] : undefined;
    };
    await screen.findByTestId("around");
    // One tap is enough: the check-in is there before any answer.
    expect(await only()).toMatchObject({ exposures: [] });
    expect((await only())?.exposures_noted).toBeUndefined();
    await press("around-animals");
    await press("around-outdoors");
    expect(await only()).toMatchObject({
      exposures: [
        { category: "animal", item: "animals" },
        { category: "outdoors", item: "outdoors" },
      ],
      exposures_noted: true,
    });
    await press("around-none");
    expect(await only()).toMatchObject({
      exposures: [],
      exposures_noted: true,
    });
    await press("around-none");
    expect((await only())?.exposures_noted).toBe(false);
  });

  it("keeps a cold and medicine with the entry (AAI-170)", async () => {
    await renderLog(createMockBackend(memoryStore()));
    await press("face-0");
    await press("around-cold_or_flu");
    await press("around-allergy_medicine");
    const list = await checkIns.list();
    expect(list.ok && list.value[0]?.exposures).toEqual([
      { category: "other", item: "cold_or_flu" },
      { category: "other", item: "allergy_medicine" },
    ]);
  });

  it("asks the same after symptoms, and keeps quick taps", async () => {
    const backend = createMockBackend(memoryStore());
    await renderLog(backend);
    await press("face-2");
    await press("symptom-sneezing");
    await press("sheet-close");
    await press("around-food");
    await press("around-animals");
    expect((await stored(backend))[0]).toMatchObject({
      symptoms: ["sneezing"],
      exposures: [
        { category: "food", item: "food" },
        { category: "animal", item: "animals" },
      ],
      exposures_noted: true,
    });
  });

  it("greets by local hour", () => {
    expect(
      [4, 5, 11, 12, 17, 18].map((h) => greetingKey(h).split(".").pop()),
    ).toEqual([
      "evening",
      "morning",
      "morning",
      "afternoon",
      "afternoon",
      "evening",
    ]);
  });
});

describe("usage counts", () => {
  afterEach(() => {
    setUsage(null);
  });

  // D32: nobody may be able to tell from the counts whether someone felt ill.
  it("are the same for a symptom entry and for Fine", async () => {
    const countsAfter = async (...taps: string[]) => {
      const storage = memoryStore();
      const usage = createUsage({
        mode: "demo",
        storage,
        meta: () => ({ app_version: "1.0.0", locale: "en", platform: "ios" }),
      });
      usage.choose(true);
      setUsage(usage);
      await renderLog(createMockBackend(memoryStore()));
      for (const id of taps) await press(id);
      await waitFor(() => {
        expect(storage.getItem(USAGE_KEY)).toContain("entry_saved");
      });
      await screen.unmount();
      return JSON.parse(storage.getItem(USAGE_KEY) ?? "null") as unknown;
    };
    const fine = await countsAfter("face-0");
    const ill = await countsAfter("face-3", "symptom-sneezing", "sheet-close");
    expect(ill).toEqual(fine);
  });
});
