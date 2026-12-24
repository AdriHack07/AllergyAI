/**
 * Location rounding (AAI-015). Coordinates are rounded to 2 decimal places (~1 km)
 * on the device before any network or storage call; raw GPS is never stored.
 * `RoundedCoords` is a type brand on each number, so call sites that need rounded
 * coordinates can't be handed raw ones by mistake (not even by overriding one field
 * of a rounded pair). Only `roundLocation` and validation produce it.
 */
declare const rounded: unique symbol;

export type RoundedDegree = number & { readonly [rounded]: true };

export interface RoundedCoords {
  readonly lat: RoundedDegree;
  readonly lon: RoundedDegree;
}

/** True when `n` has at most 2 decimal places (~1 km for coordinates). */
export const isRoundedDegree = (n: number): n is RoundedDegree =>
  Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function roundLocation(coords: {
  lat: number;
  lon: number;
}): RoundedCoords {
  return {
    lat: round2(Math.min(90, Math.max(-90, coords.lat))) as RoundedDegree,
    lon: round2(Math.min(180, Math.max(-180, coords.lon))) as RoundedDegree,
  };
}
