import { getSupabaseClient } from "../supabase/client";
import { createMockConsentStore } from "./mock";
import { createSupabaseConsentStore } from "./supabase";
import type { ConsentStore } from "./types";

export function createConsentStore(
  mode = process.env.EXPO_PUBLIC_BACKEND as string | undefined,
): ConsentStore {
  return mode === "mock"
    ? createMockConsentStore()
    : createSupabaseConsentStore(getSupabaseClient());
}
