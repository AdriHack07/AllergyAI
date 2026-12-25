import { act } from "@testing-library/react-native";
import { UsageBatch, type UsageState } from "core";
import { router } from "expo-router";
import { renderRouter, screen } from "expo-router/testing-library";
import { memoryStore, type KeyValueStore } from "../backend/mock";
import { wipeAppStorage } from "../features/deletion/demoWipe";
import { setUsage } from "./index";
import { USAGE_KEY, createUsage, type UsageMode } from "./store";
import { screenOf, timeBucket } from "./UsageTracker";

jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth(),
}));
jest.mock("../consent/create", () => ({
  createConsentStore: () =>
    jest
      .requireActual<typeof import("../consent/mock")>("../consent/mock")
      .createGrantedMockConsentStore(),
}));

function setup(mode: UsageMode = "on", storage: KeyValueStore = memoryStore()) {
  const sent: UsageBatch[] = [];
  const reply = { status: 200, fail: false };
  const u = createUsage({
    mode,
    url: "https://collector.test/usage",
    storage,
    now: () => new Date("2027-01-01T09:00:00Z"),
    send: (_, batch) => {
      sent.push(batch);
      return reply.fail
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(reply.status);
    },
    meta: () => ({ app_version: "1.0.0", locale: "en", platform: "ios" }),
  });
  const saved = () =>
    JSON.parse(storage.getItem(USAGE_KEY) ?? "null") as UsageState | null;
  return { u, sent, reply, saved, storage };
}

afterEach(() => {
  setUsage(null);
});

describe("usage counts on the phone", () => {
  it("stores and sends nothing before a yes, and nothing after a no", async () => {
    const { u, sent, saved } = setup();
    u.track("app_open", {});
    expect(u.variant("paywall_layout")).toBe("example");
    await u.flush();
    expect(saved()).toBeNull();
    u.choose(true);
    u.track("app_open", {});
    u.choose(false);
    u.track("app_open", {});
    await u.flush();
    expect(saved()).toMatchObject({ choice: "no", counts: [], steps: [] });
    expect(sent).toEqual([]);
  });

  it("sends a valid batch once", async () => {
    const { u, sent, saved } = setup();
    u.choose(true);
    u.track("app_open", {});
    await u.flush();
    await u.flush();
    expect(sent).toHaveLength(1);
    expect(UsageBatch.safeParse(sent[0]).success).toBe(true);
    expect(saved()).toMatchObject({ counts: [], pending: null });
  });

  it("sends a failed batch again unchanged, then what came after", async () => {
    const { u, sent, reply } = setup();
    u.choose(true);
    reply.fail = true;
    await u.flush();
    reply.fail = false;
    reply.status = 503;
    u.track("app_open", {});
    await u.flush();
    reply.status = 200;
    await u.flush();
    await u.flush();
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[2]).toEqual(sent[0]);
    expect(sent[3]?.counts.map((c) => c.name)).toEqual(["app_open"]);
  });

  it("drops a batch the server refuses for good", async () => {
    const { u, reply, saved } = setup();
    u.choose(true);
    reply.status = 400;
    await u.flush();
    expect(saved()?.pending).toBeNull();
  });

  it("never sends in the demo and does nothing when switched off", async () => {
    const demo = setup("demo");
    demo.u.choose(true);
    await demo.u.flush();
    expect(demo.saved()?.counts).toHaveLength(1);
    expect(demo.sent).toEqual([]);
    const off = setup("off");
    off.u.choose(true);
    off.u.track("app_open", {});
    expect(off.saved()).toBeNull();
  });

  it("is removed by Delete everything", () => {
    const keys = new Map<string, string>();
    const storage = {
      getItem: (k: string) => keys.get(k) ?? null,
      setItem: (k: string, v: string) => void keys.set(k, v),
      removeItem: (k: string) => void keys.delete(k),
      key: (i: number) => [...keys.keys()][i] ?? null,
      get length() {
        return keys.size;
      },
    };
    const { u } = setup("on", storage);
    u.choose(true);
    wipeAppStorage(storage);
    u.track("app_open", {});
    expect(keys.size).toBe(0);
    expect(u.choice()).toBe("unset");
  });

  it("keeps the answer when an update removed an event, and survives broken storage", () => {
    const { u, storage, saved } = setup();
    u.choose(true);
    const state = saved()!;
    storage.setItem(
      USAGE_KEY,
      JSON.stringify({
        ...state,
        counts: [{ ...state.counts[0], name: "old" }],
      }),
    );
    expect(u.choice()).toBe("yes");
    storage.setItem(USAGE_KEY, "{");
    expect(u.choice()).toBe("unset");
  });
});

describe("page views", () => {
  it("logs pages without ids and with rough times", () => {
    expect(screenOf("/log")).toBe("today");
    expect(screenOf("/profile/data")).toBe("profile");
    expect(screenOf("/episode")).toBe("other");
    expect(screenOf("/episode/123?note=x")).toBe("other");
    expect([1, 5_000, 30_000, 120_000].map(timeBucket)).toEqual([
      "under_5s",
      "5_to_30s",
      "30s_to_2m",
      "over_2m",
    ]);
  });

  it("follows the route", async () => {
    const { u, saved } = setup("demo");
    u.choose(true);
    setUsage(u);
    await renderRouter("./app", { initialUrl: "/settings" });
    await screen.findByTestId("sign-out");
    await act(() => {
      router.push("/about-analysis");
    });
    const views = saved()
      ?.counts.filter((c) => c.name === "screen_view")
      .map((c) => c.props);
    expect(views).toEqual([
      { screen: "profile", from: "none" },
      { screen: "about_analysis", from: "profile" },
    ]);
  });
});
