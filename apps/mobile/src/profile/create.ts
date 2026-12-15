import { createSupabaseClientFromEnv } from "../auth/supabase";
import { createMockProfileStore } from "./mock";
import { createSupabaseProfileStore } from "./supabase";
import type { ProfileStore } from "./types";

/** Same switch as the backend: EXPO_PUBLIC_BACKEND=mock keeps preferences in the browser. */
export function createProfileStore(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): ProfileStore {
  return mode === "mock"
    ? createMockProfileStore()
    : createSupabaseProfileStore(createSupabaseClientFromEnv());
}
