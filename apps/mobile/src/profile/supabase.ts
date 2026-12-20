import type { SupabaseClient } from "@supabase/supabase-js";
import { err, ok } from "core";
import { Profile, type ProfileStore } from "./types";

interface ProfileRow {
  locale: string;
  units: string;
  timezone: string;
  home_lat: number | string | null;
  home_lon: number | string | null;
  home_place_name: string | null;
}

export function rowToProfile(row: ProfileRow): Profile | null {
  const parsed = Profile.safeParse({
    locale: row.locale,
    units: row.units,
    timezone: row.timezone,
    home:
      row.home_lat !== null && row.home_lon !== null
        ? {
            lat: Number(row.home_lat),
            lon: Number(row.home_lon),
            placeName: row.home_place_name,
          }
        : null,
  });
  return parsed.success ? parsed.data : null;
}

/** public.profiles (owner-only RLS). Takes the client so it has no React Native imports. */
export function createSupabaseProfileStore(
  client: SupabaseClient | null,
): ProfileStore {
  if (!client) {
    const notConfigured = () => Promise.resolve(err("not_configured" as const));
    return { load: notConfigured, save: notConfigured };
  }
  return {
    async load() {
      const { data, error } = await client
        .from("profiles")
        .select("locale, units, timezone, home_lat, home_lon, home_place_name")
        .maybeSingle<ProfileRow>();
      if (error) return err("storage_unavailable");
      return ok(data ? rowToProfile(data) : null);
    },
    async save(profile) {
      const parsed = Profile.safeParse(profile);
      if (!parsed.success) return err("invalid_input");
      const p = parsed.data;
      const { error } = await client.from("profiles").upsert(
        {
          locale: p.locale,
          units: p.units,
          timezone: p.timezone,
          home_lat: p.home?.lat ?? null,
          home_lon: p.home?.lon ?? null,
          home_place_name: p.home?.placeName ?? null,
        },
        { onConflict: "user_id" },
      );
      return error ? err("storage_unavailable") : ok(p);
    },
  };
}
