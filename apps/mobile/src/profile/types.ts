import { Coords, POLLEN_TYPES, type Result } from "core";
import { z } from "zod";

/** What a person can say they already know they react to, as the analysis names it. */
export const KNOWN_ALLERGIES = [
  ...POLLEN_TYPES.map((p) => `pollen.${p}` as const),
  "animal.animals",
] as const;
export type KnownAllergy = (typeof KNOWN_ALLERGIES)[number];

/** User preferences (AAI-014). Mirrors public.profiles. */
export const Profile = z.object({
  locale: z.enum(["en", "de"]),
  units: z.enum(["metric", "imperial"]),
  timezone: z.string().min(1).max(64),
  home: Coords.extend({
    placeName: z.string().max(120).nullable(),
  }).nullable(),
  /** On the phone only: public.profiles has no column for it (AAI-170). */
  knownAllergies: z.array(z.enum(KNOWN_ALLERGIES)).optional(),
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
