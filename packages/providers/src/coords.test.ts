import { roundLocation, type RoundedCoords } from "core";
import { describe, expect, it } from "vitest";
import type { SnapshotEpisode } from "./snapshot.js";
import type { ContextRequest } from "./types.js";

/**
 * AAI-015, checked by `pnpm typecheck`: each `@ts-expect-error` fails the build if
 * unrounded numbers become accepted. Never called.
 */
export function refusedByTheCompiler(
  raw: { lat: number; lon: number },
  send: (request: ContextRequest) => void,
) {
  const rest = { at: "2026-04-14T08:30:00Z", variables: [] };
  send({ ...roundLocation(raw), ...rest });
  // @ts-expect-error plain numbers
  send({ ...raw, ...rest });
  // @ts-expect-error one raw value on top of a rounded pair
  send({ ...roundLocation(raw), lat: raw.lat, ...rest });
  // @ts-expect-error plain numbers
  const snapshot: SnapshotEpisode = { started_at: rest.at, location: raw };
  // @ts-expect-error plain numbers
  const coords: RoundedCoords = raw;
  return [snapshot, coords];
}

describe("RoundedCoords", () => {
  it("is what roundLocation produces", () => {
    expect(roundLocation({ lat: 48.208176, lon: 16.373819 })).toEqual({
      lat: 48.21,
      lon: 16.37,
    });
  });
});
