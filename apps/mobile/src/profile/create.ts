import { buildMode, isOnDevice } from "../backend/types";
import { getSupabaseClient } from "../supabase/client";
import { createMockProfileStore } from "./mock";
import { createSupabaseProfileStore } from "./supabase";
import type { ProfileStore } from "./types";

/** Same switch as the backend: EXPO_PUBLIC_BACKEND=mock keeps preferences in the browser. */
export function createProfileStore(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): ProfileStore {
  return isOnDevice(buildMode(mode))
    ? createMockProfileStore()
    : createSupabaseProfileStore(getSupabaseClient());
}
