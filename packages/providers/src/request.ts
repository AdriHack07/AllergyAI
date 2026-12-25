import type { ContextRequest, DaysRequest, ProviderError } from "./types.js";

const twoDecimals = (n: number): boolean =>
  Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

/** Rejects requests that would send precise location or an unparseable time. */
export function validateRequest(request: ContextRequest): ProviderError | null {
  if (!twoDecimals(request.lat) || !twoDecimals(request.lon))
    return { kind: "invalid_request", reason: "unrounded_coordinates" };
  if (Number.isNaN(Date.parse(request.at)))
    return { kind: "invalid_request", reason: "bad_time" };
  return null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The same rules for a run of days. */
export function validateDaysRequest(
  request: DaysRequest,
): ProviderError | null {
  if (!twoDecimals(request.lat) || !twoDecimals(request.lon))
    return { kind: "invalid_request", reason: "unrounded_coordinates" };
  if (
    !DATE.test(request.from) ||
    !DATE.test(request.to) ||
    request.from > request.to
  )
    return { kind: "invalid_request", reason: "bad_time" };
  return null;
}
