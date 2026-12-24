import type { ContextSnapshot, Result, RoundedCoords } from "core";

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

export interface WeatherProvider {
  readonly name: string;
  getContext(
    request: ContextRequest,
  ): Promise<Result<ContextSnapshot, ProviderError>>;
}
