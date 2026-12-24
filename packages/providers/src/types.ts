import type { ContextSnapshot, DayRecord, Result, RoundedCoords } from "core";

export type ContextVariable = "weather" | "pollen" | "air_quality";

/** Coordinates must already be rounded to 2 dp (AGENTS.md privacy rules). */
export interface ContextRequest extends RoundedCoords {
  /** UTC ISO-8601 instant of the episode start. */
  at: string;
  variables: readonly ContextVariable[];
}

export type ProviderError =
  | { kind: "invalid_request"; reason: "unrounded_coordinates" | "bad_time" }
  | { kind: "timeout" }
  | { kind: "rate_limited"; retryAfterSeconds: number | null }
  | { kind: "server_error"; status: number }
  | { kind: "malformed_response" };

/** Whole days at one place (AAI-151). */
export interface DaysRequest extends RoundedCoords {
  /** First and last calendar day ("YYYY-MM-DD"), at most about 90 days back. */
  from: string;
  to: string;
  /** IANA time zone in which the days begin and end. */
  timezone: string;
}

export interface WeatherProvider {
  readonly name: string;
  /** Credit line for what getDays returns. */
  readonly attribution?: string;
  getContext(
    request: ContextRequest,
  ): Promise<Result<ContextSnapshot, ProviderError>>;
  /** Missing where a source has no whole days (the demo's fixtures). */
  getDays?(request: DaysRequest): Promise<Result<DayRecord[], ProviderError>>;
}
