import { roundLocation } from "core";
import type { EpisodeInput } from "../../backend/types";
import type { CheckInInput } from "../../checkins/store";
import type { Profile } from "../../profile/types";

/**
 * AAI-015, checked by `pnpm typecheck`: what the Supabase backend, check-in store and
 * profile store accept. Each `@ts-expect-error` fails the build if plain numbers get in.
 */
export function refusedByTheCompiler(raw: { lat: number; lon: number }) {
  // @ts-expect-error plain numbers
  const episode: EpisodeInput["location"] = { ...raw, source: "home" };
  // @ts-expect-error plain numbers
  const checkIn: CheckInInput["location"] = { ...raw, source: "home" };
  // @ts-expect-error plain numbers
  const home: Profile["home"] = { ...raw, placeName: null };
  return [episode, checkIn, home];
}

it("accepts what roundLocation produces", () => {
  const home: Profile["home"] = {
    ...roundLocation({ lat: 48.208176, lon: 16.373819 }),
    placeName: null,
  };
  expect(home).toEqual({ lat: 48.21, lon: 16.37, placeName: null });
});
