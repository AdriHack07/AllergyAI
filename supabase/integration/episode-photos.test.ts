import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  createPhotoStore,
  PHOTO_BUCKET,
} from "../../apps/mobile/src/backend/photos";
import { createSupabaseBackend } from "../../apps/mobile/src/backend/supabase";
import type { EpisodeInput } from "../../apps/mobile/src/backend/types";
import { createSupabaseConsentStore } from "../../apps/mobile/src/consent/supabase";
import {
  cleanJpeg,
  gpsJpeg,
} from "../../packages/core/src/__tests__/jpeg-fixture";
import { deleteAccount } from "../functions/delete-account/service";
import { localServiceRoleKey, localSupabase, signInFreshUser } from "./local";

// AAI-021: photos against local Supabase Storage with the real policies.
const options = { auth: { persistSession: false, autoRefreshToken: false } };

const input: EpisodeInput = {
  started_at: "2026-04-14T07:30:00.000Z",
  timezone: "Europe/Vienna",
  severity: 1,
  duration_minutes: null,
  onset_to_peak_minutes: null,
  symptoms: ["rash"],
  exposures: [],
  notes: "",
  location: null,
  context: null,
  red_flag_rules: [],
};

async function freshUser() {
  const { apiUrl, anonKey, mailpitUrl } = localSupabase();
  const client = createClient(apiUrl, anonKey, options);
  await signInFreshUser(client, mailpitUrl);
  const id = (await client.auth.getUser()).data.user?.id ?? "";
  await createSupabaseConsentStore(client).grant([
    "health_data",
    "photo_storage",
  ]);
  return { client, id };
}

async function episodeWithPhoto(client: SupabaseClient) {
  const created = await createSupabaseBackend(client).createEpisode(input);
  if (!created.ok) throw new Error(created.error);
  const photo = await createPhotoStore(client).upload(
    created.value.id,
    gpsJpeg(),
  );
  if (!photo.ok) throw new Error(photo.error);
  return { episodeId: created.value.id, path: photo.value.path };
}

describe("episode photos on local Supabase", () => {
  it(
    "stores no EXIF, hides photos from others and deletes them with the episode or account",
    { timeout: 90_000 },
    async () => {
      const { apiUrl } = localSupabase();
      const admin = createClient(apiUrl, localServiceRoleKey(), options);
      const a = await freshUser();
      const b = await freshUser();
      const first = await episodeWithPhoto(a.client);
      const second = await episodeWithPhoto(a.client);
      const exists = async (path: string) =>
        !(await admin.storage.from(PHOTO_BUCKET).download(path)).error;

      // The stored object is the stripped picture, reachable through a signed URL.
      const signed = await createPhotoStore(a.client).signedUrls(
        first.episodeId,
      );
      if (!signed.ok) throw new Error(signed.error);
      expect(signed.value.map((p) => [p.path, p.orientation])).toEqual([
        [first.path, 6],
      ]);
      const fetched = await fetch(signed.value[0]?.url ?? "");
      expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(cleanJpeg());

      // Another user can't download, sign, list, add or remove.
      const other = b.client.storage.from(PHOTO_BUCKET);
      expect((await other.download(first.path)).data).toBeNull();
      expect((await other.createSignedUrl(first.path, 60)).data).toBeNull();
      const folder = `${a.id}/${first.episodeId}`;
      expect((await other.list(folder)).data).toEqual([]);
      expect(
        await createPhotoStore(b.client).upload(first.episodeId, gpsJpeg()),
      ).toMatchObject({ ok: false });
      await other.remove([first.path]);
      expect(await exists(first.path)).toBe(true);

      const backend = createSupabaseBackend(a.client);
      expect((await backend.deleteEpisode(first.episodeId)).ok).toBe(true);
      expect(await exists(first.path)).toBe(false);
      expect(await exists(second.path)).toBe(true);

      expect((await deleteAccount(admin, a.id)).ok).toBe(true);
      expect(await exists(second.path)).toBe(false);
    },
  );
});
