import { getLocales } from "expo-localization";
import i18next, { type i18n } from "i18next";
import { initReactI18next } from "react-i18next";
import de from "./de.json";
import en from "./en.json";

export const SUPPORTED_LOCALES = ["en", "de"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

/** Device locale if supported, otherwise English (DECISIONS D7). */
export function deviceLocale(): Locale {
  const code = getLocales()[0].languageCode;
  return isLocale(code) ? code : "en";
}

export const resources = {
  en: { translation: en },
  de: { translation: de },
} as const;

/** Creates an initialised i18next instance. Separate instances keep tests independent. */
export function createI18n(locale: Locale = deviceLocale()): i18n {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: locale,
    fallbackLng: "en",
    supportedLngs: SUPPORTED_LOCALES,
    interpolation: { escapeValue: false },
    initAsync: false,
    returnNull: false,
  });
  return instance;
}
