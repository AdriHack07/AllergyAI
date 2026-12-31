import type { ContextSnapshot, RoundedCoords } from "core";
import type { ProviderError, WeatherProvider } from "providers";

/** Where and when an entry was; what a lookup needs. */
export interface Spot {
  at: string;
  location: RoundedCoords | null;
}

export const sameSpot = (a: Spot, b: Spot): boolean =>
  a.at === b.at &&
  a.location?.lat === b.location?.lat &&
  a.location?.lon === b.location?.lon;

/** True for an entry with a place whose weather is still missing but could be found. */
export const isWaiting = (entry: {
  location: Spot["location"];
  context: ContextSnapshot | null;
}): boolean =>
  entry.location !== null &&
  (entry.context === null ||
    (entry.context.status === "unavailable" &&
      entry.context.reason !== "out_of_coverage"));

const unavailable = (error: ProviderError): ContextSnapshot => ({
  status: "unavailable",
  reason:
    error.kind === "rate_limited" ? "rate_limited" : "provider_unavailable",
});

/** Entries looked up again per catch-up. */
const MAX_RETRIES = 20;

/**
 * Weather, pollen and air quality for entries already stored on this device. Entries are
 * saved first and looked up after, so a slow or missing connection never holds up a save
 * and closing the app right after a tap loses nothing.
 */
export class ContextLookup {
  private readonly running = new Map<string, Promise<void>>();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly provider: WeatherProvider,
    /** Stores the result if the entry is still at that spot; true if something changed. */
    private readonly store: (
      id: string,
      spot: Spot,
      context: ContextSnapshot,
    ) => boolean,
  ) {}

  /** Runs `listener` whenever a lookup changed an entry. Returns the way to stop. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(id: string, spot: Spot): Promise<void> {
    const { location } = spot;
    if (!location) return Promise.resolve();
    const key = [id, spot.at, location.lat, location.lon].join(" ");
    const already = this.running.get(key);
    if (already) return already;
    const lookup = this.fetch(location, spot.at)
      .then((context) => {
        if (this.store(id, spot, context))
          for (const listener of this.listeners) listener();
      })
      .finally(() => {
        this.running.delete(key);
      });
    this.running.set(key, lookup);
    return lookup;
  }

  /** The newest waiting entries, one after the other. */
  async catchUp(waiting: readonly { id: string; spot: Spot }[]): Promise<void> {
    const newest = [...waiting]
      .sort((a, b) => Date.parse(b.spot.at) - Date.parse(a.spot.at))
      .slice(0, MAX_RETRIES);
    for (const { id, spot } of newest) await this.start(id, spot);
  }

  /** Resolves once no lookup is running. */
  async settled(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running.values());
  }

  private async fetch(
    { lat, lon }: RoundedCoords,
    at: string,
  ): Promise<ContextSnapshot> {
    try {
      const r = await this.provider.getContext({
        lat,
        lon,
        at,
        variables: ["weather", "pollen", "air_quality"],
      });
      return r.ok ? r.value : unavailable(r.error);
    } catch {
      return { status: "unavailable", reason: "provider_unavailable" };
    }
  }
}
