import { getCalendars, getLocales } from "expo-localization";
import { Platform } from "react-native";
import type { Locale } from "./index";

/**
 * Language tag for dates and times: the app's language with the phone's region, so an
 * iPhone in Austria reads "24 December" in English and "Jänner" in German. Numbers and
 * texts use the language alone.
 */
export function dateTag(locale: Locale): string {
  const device = getLocales()[0];
  const tag =
    device.languageCode === locale && device.languageTag
      ? device.languageTag
      : device.regionCode
        ? `${locale}-${device.regionCode}`
        : locale;
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? locale;
  } catch {
    return locale;
  }
}

/** The phone's own 24-hour switch wins over what is usual in its region. */
export function uses24Hours(tag: string): boolean {
  const device =
    Platform.OS === "web" ? null : getCalendars()[0].uses24hourClock;
  return (
    device ??
    new Intl.DateTimeFormat(tag, { hour: "numeric" }).resolvedOptions()
      .hour12 !== true
  );
}
