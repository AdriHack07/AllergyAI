import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BackendProvider, type Backend } from "./backend";
import { createI18n, type Locale } from "./i18n";

export function AppProviders({
  locale,
  backend,
  children,
}: {
  locale?: Locale;
  backend?: Backend;
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18n(locale), [locale]);
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <BackendProvider backend={backend}>{children}</BackendProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
