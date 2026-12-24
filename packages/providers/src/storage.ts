/**
 * AAI-021: removes every stored object under a folder through the Storage API (Supabase
 * forbids deleting storage.objects rows with SQL). Takes the bucket as a parameter.
 */
import { err, ok, type Result } from "core";

export interface StorageFailure {
  /** Missing when the server couldn't be reached. */
  readonly status?: number;
}

export interface FolderBucket {
  list(
    folder: string,
    options: { limit: number },
  ): PromiseLike<{
    data: { name: string; id: string | null }[] | null;
    error: StorageFailure | null;
  }>;
  remove(paths: string[]): PromiseLike<{
    data: unknown[] | null;
    error: StorageFailure | null;
  }>;
}

export const STORAGE_PAGE_SIZE = 100;

export type RemoveFolderError = "offline" | "storage_unavailable";

export const storageError = (error: StorageFailure): RemoveFolderError =>
  error.status === undefined ? "offline" : "storage_unavailable";

/**
 * Always reads the first page again, since removed objects drop out of the listing.
 * Succeeds only once the folder lists as empty.
 */
export async function removeFolder(
  bucket: FolderBucket,
  folder: string,
): Promise<Result<null, RemoveFolderError>> {
  for (;;) {
    const page = await bucket.list(folder, { limit: STORAGE_PAGE_SIZE });
    if (page.error) return err(storageError(page.error));
    if (!page.data) return err("storage_unavailable");
    if (page.data.length === 0) return ok(null);
    const files: string[] = [];
    for (const item of page.data) {
      const path = `${folder}/${item.name}`;
      if (item.id !== null) {
        files.push(path);
        continue;
      }
      const sub = await removeFolder(bucket, path); // a subfolder has no id
      if (!sub.ok) return sub;
    }
    if (files.length === 0) continue;
    const removed = await bucket.remove(files);
    if (removed.error) return err(storageError(removed.error));
    // A policy can skip objects without an error: stop instead of looping.
    if (removed.data?.length !== files.length)
      return err("storage_unavailable");
  }
}
