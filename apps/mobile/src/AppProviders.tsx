import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, type AuthClient } from "./auth";
import { BackendProvider, type Backend } from "./backend";
import { ConsentProvider, type ConsentStore } from "./consent";
import { createI18n, type Locale } from "./i18n";
import { PremiumProvider, type PremiumStore } from "./premium";
import { PreferencesProvider, type ProfileStore } from "./profile";
import { WidgetSync } from "./widgets/WidgetSync";

export function AppProviders({
  locale,
  backend,
  auth,
  profileStore,
  consentStore,
  premiumStore,
  children,
}: {
  locale?: Locale;
  backend?: Backend;
  auth?: AuthClient;
  profileStore?: ProfileStore;
  consentStore?: ConsentStore;
  premiumStore?: PremiumStore;
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18n(locale), [locale]);
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <AuthProvider client={auth}>
          <ConsentProvider store={consentStore}>
            <PreferencesProvider store={profileStore}>
              <PremiumProvider store={premiumStore}>
                <BackendProvider backend={backend}>
                  <WidgetSync />
                  {children}
                </BackendProvider>
              </PremiumProvider>
            </PreferencesProvider>
          </ConsentProvider>
        </AuthProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
