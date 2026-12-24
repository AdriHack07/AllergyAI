/**
 * AAI-021: private episode photos (bucket `episode-photos`, path `{user}/{episode}/{file}`).
 * Metadata is stripped on the device before anything is sent. No screen uses this yet.
 *
 * Stripping removes the EXIF rotation, so the orientation (1–8) is kept in the file name and
 * returned with each photo; whoever shows the picture has to rotate it.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok, stripJpegMetadata, type Result } from "core";
import {
  removeFolder,
  storageError,
  STORAGE_PAGE_SIZE,
  type RemoveFolderError,
} from "providers";

export const PHOTO_BUCKET = "episode-photos";
/** Same limit as the bucket (supabase/migrations/*_episode_photos.sql). */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** Signed URLs live 10 minutes at most. */
export const SIGNED_URL_SECONDS = 600;

export type PhotoError =
  "invalid_image" | "too_large" | "not_signed_in" | RemoveFolderError;

export interface Photo {
  path: string;
  orientation: number;
}

export interface SignedPhoto extends Photo {
  url: string;
}

const orientationFrom = (path: string) =>
  Number(/_o([1-8])\.jpg$/.exec(path)?.[1] ?? 1);

/** The signed-in user's folder for one episode, or null when signed out. */
async function episodeFolder(client: SupabaseClient, episodeId: string) {
  const userId = (await client.auth.getSession()).data.session?.user.id;
  return userId ? `${userId}/${episodeId}` : null;
}

/** Removes every photo of the signed-in user's episode. */
export async function removeEpisodePhotos(
  client: SupabaseClient,
  episodeId: string,
): Promise<Result<null, PhotoError>> {
  const folder = await episodeFolder(client, episodeId);
  if (!folder) return err("not_signed_in");
  return removeFolder(client.storage.from(PHOTO_BUCKET), folder);
}

export function createPhotoStore(client: SupabaseClient) {
  const bucket = () => client.storage.from(PHOTO_BUCKET);
  return {
    async upload(
      episodeId: string,
      jpeg: Uint8Array,
    ): Promise<Result<Photo, PhotoError>> {
      const stripped = stripJpegMetadata(jpeg);
      if (!stripped.ok) return err("invalid_image");
      const { bytes, orientation } = stripped.value;
      if (bytes.length > MAX_PHOTO_BYTES) return err("too_large");
      const folder = await episodeFolder(client, episodeId);
      if (!folder) return err("not_signed_in");
      // Unique within one episode's folder; it doesn't need to be secret.
      const file = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const path = `${folder}/${file}_o${String(orientation)}.jpg`;
      const { error } = await bucket().upload(path, bytes, {
        contentType: "image/jpeg",
        upsert: false,
      });
      return error ? err(storageError(error)) : ok({ path, orientation });
    },

    /** The episode's photos (first page) with short-lived URLs. */
    async signedUrls(
      episodeId: string,
    ): Promise<Result<SignedPhoto[], PhotoError>> {
      const folder = await episodeFolder(client, episodeId);
      if (!folder) return err("not_signed_in");
      const list = await bucket().list(folder, { limit: STORAGE_PAGE_SIZE });
      if (list.error) return err(storageError(list.error));
      const paths = list.data.map((f) => `${folder}/${f.name}`);
      if (paths.length === 0) return ok([]);
      const signed = await bucket().createSignedUrls(paths, SIGNED_URL_SECONDS);
      if (signed.error) return err(storageError(signed.error));
      return ok(
        signed.data.flatMap((s) =>
          s.path && s.signedUrl && !s.error
            ? [
                {
                  path: s.path,
                  url: s.signedUrl,
                  orientation: orientationFrom(s.path),
                },
              ]
            : [],
        ),
      );
    },

    removeAll: (episodeId: string) => removeEpisodePhotos(client, episodeId),
  };
}
