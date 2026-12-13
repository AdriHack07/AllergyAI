import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { createI18n, type Locale } from "./i18n";

export function AppProviders({
  locale,
  children,
}: {
  locale?: Locale;
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18n(locale), [locale]);
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </SafeAreaProvider>
  );
}
