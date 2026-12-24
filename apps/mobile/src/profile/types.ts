import { Coords, type Result } from "core";
import { z } from "zod";

/** User preferences (AAI-014). Mirrors public.profiles. */
export const Profile = z.object({
  locale: z.enum(["en", "de"]),
  units: z.enum(["metric", "imperial"]),
  timezone: z.string().min(1).max(64),
  home: Coords.extend({
    placeName: z.string().max(120).nullable(),
  }).nullable(),
});
export type Profile = z.infer<typeof Profile>;
export type Units = Profile["units"];

export type ProfileError =
  "storage_unavailable" | "invalid_input" | "not_configured";

/** Where preferences are kept: the browser in the demo, public.profiles with Supabase. */
export interface ProfileStore {
  load(): Promise<Result<Profile | null, ProfileError>>;
  save(profile: Profile): Promise<Result<Profile, ProfileError>>;
}
