import type { SupabaseClient } from "@supabase/supabase-js";
import { createPhotoStore, SIGNED_URL_SECONDS } from "./photos";
import { createSupabaseBackend } from "./supabase";

/** A 1×1 grey JPEG with a comment that must not be uploaded. */
const JPEG = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xfe, 0, 3, 0x41, 0xff, 0xc0, 0, 11, 8, 0, 1, 0, 1, 1, 1,
  0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x3f, 0xff, 0xd9,
]);

function fakeClient({ removeFails = false, userId = "user" } = {}) {
  const files = new Set<string>();
  const calls: string[] = [];
  const upload = jest.fn((...[path]: [string, Uint8Array]) => {
    files.add(path);
    return Promise.resolve({ error: null });
  });
  const createSignedUrls = jest.fn((...[paths]: [string[], number]) =>
    Promise.resolve({
      data: paths.map((path) => ({
        path,
        signedUrl: "https://s",
        error: null,
      })),
      error: null,
    }),
  );
  const bucket = {
    upload,
    createSignedUrls,
    list: (folder: string) =>
      Promise.resolve({
        data: [...files]
          .filter((p) => p.startsWith(`${folder}/`))
          .map((p) => ({ name: p.slice(folder.length + 1), id: p })),
        error: null,
      }),
    remove: (paths: string[]) => {
      calls.push("remove photos");
      if (removeFails)
        return Promise.resolve({ data: null, error: { status: 500 } });
      paths.forEach((p) => files.delete(p));
      return Promise.resolve({ data: paths, error: null });
    },
  };
  const client = {
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: userId ? { user: { id: userId } } : null },
        }),
    },
    storage: { from: () => bucket },
    from: () => ({
      delete: () => ({
        eq: () => ({
          select: () => {
            calls.push("delete episode");
            return Promise.resolve({ data: [{ id: "e1" }], error: null });
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { client, files, calls, upload, createSignedUrls };
}

test("uploads the stripped picture and signs URLs for 10 minutes at most", async () => {
  const { client, upload, createSignedUrls } = fakeClient();
  const store = createPhotoStore(client);
  const photo = await store.upload("e1", JPEG);
  expect(photo.ok && photo.value.path).toMatch(/^user\/e1\/[\w-]+_o1\.jpg$/);
  expect(upload.mock.calls[0]?.[1]).toHaveLength(JPEG.length - 5);
  const signed = await store.signedUrls("e1");
  expect(signed.ok && signed.value).toHaveLength(1);
  expect(createSignedUrls.mock.calls[0]?.[1]).toBe(SIGNED_URL_SECONDS);
  expect(SIGNED_URL_SECONDS).toBeLessThanOrEqual(600);
});

test("sends nothing that isn't a JPEG or when signed out", async () => {
  const signedIn = fakeClient();
  expect(
    await createPhotoStore(signedIn.client).upload("e1", Uint8Array.of(1, 2)),
  ).toEqual({ ok: false, error: "invalid_image" });
  const signedOut = fakeClient({ userId: "" });
  expect(await createPhotoStore(signedOut.client).upload("e1", JPEG)).toEqual({
    ok: false,
    error: "not_signed_in",
  });
  expect(signedIn.upload).not.toHaveBeenCalled();
  expect(signedOut.upload).not.toHaveBeenCalled();
});

test("deleting an episode removes its photos first", async () => {
  const { client, files, calls } = fakeClient();
  await createPhotoStore(client).upload("e1", JPEG);
  expect((await createSupabaseBackend(client).deleteEpisode("e1")).ok).toBe(
    true,
  );
  expect(files.size).toBe(0);
  expect(calls).toEqual(["remove photos", "delete episode"]);
});

test("keeps the episode when its photos can't be removed", async () => {
  const { client, calls } = fakeClient({ removeFails: true });
  await createPhotoStore(client).upload("e1", JPEG);
  expect(await createSupabaseBackend(client).deleteEpisode("e1")).toEqual({
    ok: false,
    error: "storage_unavailable",
  });
  expect(calls).toEqual(["remove photos"]);
});
