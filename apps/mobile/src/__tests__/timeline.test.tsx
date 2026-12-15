import { Slot } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { err } from "core";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import { createOutboxBackend } from "../backend/outbox";
import { createGrantedMockConsentStore } from "../consent/mock";
import { createMockBackend, memoryStore } from "../backend/mock";
import type { Backend, EpisodeInput } from "../backend";
import TimelineScreen from "../../app/(tabs)/timeline";
import EpisodeDetail from "../../app/episode";
import { createSupabaseBackend } from "../backend/supabase";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const input = (over: Partial<EpisodeInput> = {}): EpisodeInput => ({
  started_at: new Date().toISOString(),
  timezone: "Europe/Vienna",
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

async function renderApp(
  backend: Backend,
  initialUrl: string,
  locale: "en" | "de" = "en",
) {
  // Episode screens are behind sign-in and consent (AAI-012/013).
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
        >
          <Slot />
        </AppProviders>
      ),
      timeline: TimelineScreen,
      episode: EpisodeDetail,
      log: () => null,
      edit: () => null,
    },
    { initialUrl },
  );
}

describe("Timeline", () => {
  it.each([
    ["en", "No episodes yet", "Log your first episode"],
    ["de", "Noch keine Episoden", "Erste Episode erfassen"],
  ] as const)(
    "shows a translated empty state (%s)",
    async (locale, title, cta) => {
      await renderApp(createMockBackend(memoryStore()), "/timeline", locale);
      expect(await screen.findByText(title)).toBeTruthy();
      expect(screen.getByRole("button", { name: cta })).toBeTruthy();
    },
  );

  it("groups episodes under Today and Yesterday with severity as text", async () => {
    const backend = createMockBackend(memoryStore());
    await backend.createEpisode(input());
    await backend.createEpisode(
      input({
        symptoms: ["cough"],
        severity: 3,
        started_at: new Date(Date.now() - 86_400_000).toISOString(),
        red_flag_rules: ["breathing"],
      }),
    );
    await renderApp(backend, "/timeline");
    expect(await screen.findByText("Today")).toBeTruthy();
    expect(screen.getByText("Yesterday")).toBeTruthy();
    expect(screen.getByText("Severity 3 · Severe")).toBeTruthy();
    expect(screen.getByText(/Emergency message shown/)).toBeTruthy();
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

describe("Episode detail", () => {
  it("keeps the episode on cancel and deletes on confirm", async () => {
    const backend = createMockBackend(memoryStore());
    const created = await backend.createEpisode(input({ notes: "Park" }));
    if (!created.ok) throw new Error("setup");
    await renderApp(backend, `/episode?id=${created.value.id}`);
    expect(await screen.findByText("Park")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("episode-delete"));
    await fireEvent.press(screen.getByTestId("delete-cancel"));
    expect((await backend.listEpisodes()).ok).toBe(true);
    expect((await backend.getEpisode(created.value.id)).ok).toBe(true);
    await fireEvent.press(screen.getByTestId("episode-delete"));
    await fireEvent.press(screen.getByTestId("delete-confirm"));
    expect((await backend.getEpisode(created.value.id)).ok).toBe(false);
  });

  it("shows a not-found state for unknown ids", async () => {
    await renderApp(createMockBackend(memoryStore()), "/episode?id=missing");
    expect(await screen.findByTestId("episode-not-found")).toBeTruthy();
  });
});
