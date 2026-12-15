/**
 * Location rounding (AAI-015). Coordinates are rounded to 2 decimal places (~1 km)
 * on the device before any network or storage call; raw GPS is never stored.
 * `RoundedCoords` is a type brand: only `roundLocation` produces it, so call sites
 * that need rounded coordinates can't be handed raw ones by mistake.
 */
declare const rounded: unique symbol;

export interface RoundedCoords {
  readonly lat: number;
  readonly lon: number;
  readonly [rounded]: true;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function roundLocation(coords: {
  lat: number;
  lon: number;
}): RoundedCoords {
  return {
    lat: round2(Math.min(90, Math.max(-90, coords.lat))),
    lon: round2(Math.min(180, Math.max(-180, coords.lon))),
  } as RoundedCoords;
}
