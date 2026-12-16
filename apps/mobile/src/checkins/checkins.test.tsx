import { fireEvent, render, screen } from "@testing-library/react-native";
import { createMockProvider } from "providers";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockProfileStore } from "../profile/mock";
import { CheckInCard } from "./CheckInCard";
import {
  createMockCheckInStore,
  DEMO_CHECKINS_KEY,
  setCheckInStore,
} from "./store";

jest.mock("expo-localization", () => ({
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));

const input = {
  checked_at: "2026-05-01T08:00:00.000Z",
  timezone: "Europe/Vienna",
  exposures: [],
  location: { lat: 48.21, lon: 16.37, source: "home" as const },
};

describe("check-in store (AAI-044, demo)", () => {
  it("saves a check-in with context from the provider and lists newest first", async () => {
    const store = createMockCheckInStore(memoryStore(), createMockProvider());
    const a = await store.create(input);
    expect(a.ok && a.value.context?.status).toBe("ok");
    await store.create({
      ...input,
      checked_at: "2026-05-02T08:00:00.000Z",
      location: null,
    });
    const list = await store.list();
    expect(list.ok && list.value.map((c) => c.checked_at)).toEqual([
      "2026-05-02T08:00:00.000Z",
      "2026-05-01T08:00:00.000Z",
    ]);
    expect(list.ok && list.value[0]?.context).toBeNull();
  });

  it("deletes a check-in, and deleting it again still succeeds", async () => {
    const store = createMockCheckInStore(memoryStore());
    const a = await store.create({ ...input, location: null });
    if (!a.ok) throw new Error("create failed");
    expect(await store.remove(a.value.id)).toEqual({ ok: true, value: null });
    expect(await store.remove(a.value.id)).toEqual({ ok: true, value: null });
    expect(await store.list()).toEqual({ ok: true, value: [] });
  });

  it("rejects unrounded locations and reports corrupt storage", async () => {
    const kv = memoryStore();
    const store = createMockCheckInStore(kv);
    const bad = await store.create({
      ...input,
      location: { lat: 48.2083, lon: 16.3731, source: "home" },
    });
    expect(bad).toEqual({ ok: false, error: "invalid_input" });
    kv.setItem(DEMO_CHECKINS_KEY, "{not json");
    expect(await store.list()).toEqual({ ok: false, error: "storage_corrupt" });
  });
});

describe("CheckInCard", () => {
  beforeEach(() => {
    setCheckInStore(createMockCheckInStore(memoryStore()));
  });

  it("saves a check-in in one tap and shows the count", async () => {
    await render(
      <AppProviders
        locale="en"
        backend={createMockBackend(memoryStore())}
        profileStore={createMockProfileStore(memoryStore())}
      >
        <CheckInCard />
      </AppProviders>,
    );
    expect(
      await screen.findByText("0 symptom-free check-ins in the last 90 days."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("checkin-save"));
    expect(await screen.findByTestId("checkin-saved")).toHaveTextContent(
      "✓ Check-in saved.",
    );
    expect(
      await screen.findByText("1 symptom-free check-in in the last 90 days."),
    ).toBeTruthy();
  });
});
