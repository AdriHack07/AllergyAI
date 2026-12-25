import { ok, roundLocation } from "core";
import { createMockProvider } from "providers";
import { createMockBackend, memoryStore } from "./mock";
import { buildMode, isOnDevice, type EpisodeInput } from "./types";

const input: EpisodeInput = {
  started_at: "2026-04-12T08:00:00.000Z",
  timezone: "Europe/Vienna",
  severity: 2,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["sneezing"],
  exposures: [],
  notes: "",
  location: {
    ...roundLocation({ lat: 48.21, lon: 16.37 }),
    source: "manual_place",
  },
  context: null,
  red_flag_rules: [],
};

describe("on-phone release (D28)", () => {
  it("is chosen only by EXPO_PUBLIC_BACKEND=local", () => {
    expect([
      buildMode("local"),
      buildMode("mock"),
      buildMode(undefined),
    ]).toEqual(["local", "mock", "supabase"]);
    expect(isOnDevice("local")).toBe(true);
    expect(isOnDevice("supabase")).toBe(false);
  });

  it("adds the weather later to entries logged offline", async () => {
    const online = createMockProvider();
    let offline = true;
    const provider: typeof online = {
      ...online,
      getContext: (r) =>
        offline
          ? Promise.resolve(
              ok({
                status: "unavailable",
                reason: "provider_unavailable",
              }),
            )
          : online.getContext(r),
    };
    const backend = createMockBackend(
      memoryStore(),
      undefined,
      provider,
      "local",
    );
    expect(backend.mode).toBe("local");
    const saved = await backend.createEpisode(input);
    if (!saved.ok) throw new Error(saved.error);
    await backend.contextSettled?.();
    const now = await backend.getEpisode(saved.value.id);
    expect(now.ok && now.value.context?.status).toBe("unavailable");
    await backend.retryContext?.();
    offline = false;
    await backend.retryContext?.();
    const later = await backend.getEpisode(saved.value.id);
    expect(later.ok && later.value.context?.status).toBe("ok");
  });
});
