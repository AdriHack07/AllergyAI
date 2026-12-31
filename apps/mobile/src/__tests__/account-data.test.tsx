import { err, ok } from "core";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Slot } from "expo-router";
import { AppProviders } from "../AppProviders";
import { createMockAuth } from "../auth/mock";
import type { AccountApi, Backend } from "../backend";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createMockCheckInStore, setCheckInStore } from "../checkins/store";
import { createGrantedMockConsentStore } from "../consent/mock";
import { buildExport } from "../features/export/buildExport";
import { DataPage } from "../features/settings/DataPage";
import { deleteEverythingOnDevice } from "../features/deletion/demoWipe";

jest.mock("expo-localization", () => ({
  getCalendars: jest.fn(() => [{ uses24hourClock: null }]),
  getLocales: jest.fn(() => [{ languageCode: "en", regionCode: "AT" }]),
}));
jest.mock("../features/deletion/demoWipe", () => ({
  deleteEverythingOnDevice: jest.fn(() => true),
}));

const withAccount = (account: AccountApi): Backend => ({
  ...createMockBackend(memoryStore()),
  mode: "supabase",
  account,
});

beforeEach(() => {
  setCheckInStore(createMockCheckInStore(memoryStore()));
});

describe("Your data with an account (AAI-033)", () => {
  it("clears this device only after the server deleted the account", async () => {
    const deleteAccount = jest
      .fn<ReturnType<AccountApi["deleteAccount"]>, []>()
      .mockResolvedValueOnce(err("offline"))
      .mockResolvedValue(ok(null));
    const backend = withAccount({
      deleteAccount,
      exportData: () => Promise.resolve(err("offline")),
    });
    await renderRouter(
      {
        _layout: () => (
          <AppProviders
            locale="en"
            backend={backend}
            auth={createMockAuth()}
            consentStore={createGrantedMockConsentStore()}
          >
            <Slot />
          </AppProviders>
        ),
        index: DataPage,
      },
      { initialUrl: "/" },
    );

    await fireEvent.press(await screen.findByTestId("wipe"));
    await fireEvent.press(screen.getByTestId("wipe-yes"));
    expect(await screen.findByRole("alert", { name: /Couldn't delete/ }));
    expect(deleteEverythingOnDevice).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId("wipe-yes"));
    expect(deleteAccount).toHaveBeenCalledTimes(2);
    expect(deleteEverythingOnDevice).toHaveBeenCalledTimes(1);
  });

  it("adds the check-ins kept on this device to the server's export", async () => {
    await createMockCheckInStore(memoryStore()).list();
    const store = createMockCheckInStore(memoryStore());
    setCheckInStore(store);
    await store.create({
      checked_at: "2026-04-14T18:00:00.000Z",
      timezone: "Europe/Vienna",
      exposures: [],
      location: null,
    });
    const backend = withAccount({
      deleteAccount: () => Promise.resolve(ok(null)),
      exportData: () =>
        Promise.resolve(
          ok({
            format_version: "1",
            exported_at: "2026-05-20T12:00:00.000Z",
            source: "server",
            profile: null,
            episodes: [],
            check_ins: [],
            reports: [],
            attribution: [],
          }),
        ),
    });
    const r = await buildExport(backend, null);
    expect(r.ok && r.value.source).toBe("server");
    expect(r.ok && r.value.check_ins).toHaveLength(1);
  });
});
