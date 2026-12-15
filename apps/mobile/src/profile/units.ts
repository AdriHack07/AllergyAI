import type { Units } from "./types";

/** Display conversion only; everything is stored metric (AGENTS.md). */
export function displayValue(
  kind: "temperature" | "humidity" | "wind" | "precipitation" | "pressure",
  metric: number,
  units: Units,
): { value: number; unit: string } {
  if (units === "metric") {
    const unit = {
      temperature: "°C",
      humidity: "%",
      wind: "km/h",
      precipitation: "mm",
      pressure: "hPa",
    }[kind];
    return { value: metric, unit };
  }
  switch (kind) {
    case "temperature":
      return { value: (metric * 9) / 5 + 32, unit: "°F" };
    case "wind":
      return { value: metric / 1.609344, unit: "mph" };
    case "precipitation":
      return { value: metric / 25.4, unit: "in" };
    case "humidity":
      return { value: metric, unit: "%" };
    case "pressure":
      return { value: metric, unit: "hPa" };
  }
}
