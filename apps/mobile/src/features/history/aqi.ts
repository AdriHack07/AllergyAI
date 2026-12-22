/** European AQI bands (EEA): upper bounds of good … very poor; above is extremely poor. */
const AQI_BANDS = [20, 40, 60, 80, 100] as const;
const AQI_KEYS = [
  "good",
  "fair",
  "moderate",
  "poor",
  "veryPoor",
  "extremelyPoor",
] as const;

export function aqiBand(aqi: number): (typeof AQI_KEYS)[number] {
  const i = AQI_BANDS.findIndex((max) => aqi <= max);
  return AQI_KEYS[i === -1 ? AQI_KEYS.length - 1 : i] ?? "extremelyPoor";
}
