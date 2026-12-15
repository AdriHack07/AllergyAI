import { createMockBackend, memoryStore } from "../../backend/mock";
import { createSupabaseBackend } from "../../backend/supabase";
import { addSampleEntries } from "./sampleData";

describe("demo sample entries (AAI-034)", () => {
  it("adds 30 entries with their sample context once; a second tap adds none", async () => {
    const backend = createMockBackend(memoryStore());
    const now = new Date("2026-05-15T12:00:00Z");
    expect(await addSampleEntries(backend, now)).toBe(30);
    expect(await addSampleEntries(backend, now)).toBe(0);
    const list = await backend.listEpisodes();
    expect(list.ok && list.value).toHaveLength(30);
    expect(list.ok && list.value.every((e) => e.context?.status === "ok")).toBe(
      true,
    );
    expect(list.ok && list.value.some((e) => e.red_flag)).toBe(false);
  });

  it("does nothing outside the demo build", async () => {
    expect(await addSampleEntries(createSupabaseBackend(null))).toBeNull();
  });
});
