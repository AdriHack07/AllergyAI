import { buildMode, isOnDevice } from "../backend/types";
import { createMockAuth } from "./mock";
import { createSupabaseAuth, createSupabaseClientFromEnv } from "./supabase";
import type { AuthClient } from "./types";

/** Same switch as the backend: EXPO_PUBLIC_BACKEND=mock is the signed-in demo. */
export function createAuth(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): AuthClient {
  return isOnDevice(buildMode(mode))
    ? createMockAuth()
    : createSupabaseAuth(createSupabaseClientFromEnv());
}
