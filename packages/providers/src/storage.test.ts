import { describe, expect, it } from "vitest";
import { removeFolder, type FolderBucket } from "./storage.js";

/** An in-memory bucket that lists one level at a time, like Supabase Storage. */
function fakeBucket(
  paths: string[],
  keep: (path: string) => boolean = () => false,
) {
  const files = new Set(paths);
  const bucket: FolderBucket = {
    list(folder, { limit }) {
      const names = new Map<string, string | null>();
      for (const path of [...files].sort()) {
        if (!path.startsWith(`${folder}/`)) continue;
        const [name = "", ...rest] = path.slice(folder.length + 1).split("/");
        names.set(name, rest.length > 0 ? null : path);
      }
      const data = [...names].map(([name, id]) => ({ name, id }));
      return Promise.resolve({ data: data.slice(0, limit), error: null });
    },
    remove(remove) {
      const data = remove.filter((p) => !keep(p) && files.delete(p));
      return Promise.resolve({ data, error: null });
    },
  };
  return { bucket, files };
}

describe("removeFolder", () => {
  it("removes all pages and subfolders, and nothing outside the folder", async () => {
    const many = Array.from({ length: 250 }, (_, i) => `u/e1/${String(i)}.jpg`);
    const folders = Array.from({ length: 120 }, (_, i) => `u/f${String(i)}/a`);
    const { bucket, files } = fakeBucket([...many, ...folders, "v/e/a.jpg"]);
    expect(await removeFolder(bucket, "u")).toEqual({ ok: true, value: null });
    expect([...files]).toEqual(["v/e/a.jpg"]);
  });

  it("reports an object that can't be removed", async () => {
    const { bucket } = fakeBucket(["u/e/a.jpg", "u/e/b.jpg"], (p) =>
      p.endsWith("b.jpg"),
    );
    expect(await removeFolder(bucket, "u")).toEqual({
      ok: false,
      error: "storage_unavailable",
    });
  });

  it("tells an unreachable server from a failing one", async () => {
    const failing = (status?: number): FolderBucket => ({
      list: () =>
        Promise.resolve({
          data: null,
          error: status === undefined ? {} : { status },
        }),
      remove: () => Promise.resolve({ data: [], error: null }),
    });
    expect(await removeFolder(failing(), "u")).toEqual({
      ok: false,
      error: "offline",
    });
    expect(await removeFolder(failing(500), "u")).toEqual({
      ok: false,
      error: "storage_unavailable",
    });
  });
});
