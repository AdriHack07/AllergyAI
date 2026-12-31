import "../src/storage/install";
import { useFonts } from "expo-font";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useSyncExternalStore } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { AppProviders } from "../src/AppProviders";
import { useAuth } from "../src/auth";
import { ErrorFallback } from "../src/components/ErrorFallback";
import { fontMap } from "../src/theme/fonts";
import { useTheme } from "../src/theme/useTheme";
import { UsageTracker } from "../src/usage/UsageTracker";

// Native keeps the splash screen up until the fonts are ready.
void SplashScreen.preventAutoHideAsync();

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <AppProviders>
      <ErrorFallback retry={() => void retry()} />
    </AppProviders>
  );
}

/**
 * Signed-out users can reach only onboarding and sign-in (AAI-012). Screens that
 * process health data also need consent: see ConsentGate (AAI-013).
 */
function Routes() {
  const { state } = useAuth();
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (state.status === "loading") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          accessibilityLabel={t("common.loading")}
          color={colors.primary}
        />
      </View>
    );
  }
  const signedIn = state.status === "signedIn";
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="about-analysis" />
      <Stack.Screen name="example" />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="consent" />
        <Stack.Screen name="setup" />
        <Stack.Screen name="usage" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="report" />
        <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
        <Stack.Screen name="trigger" />
        <Stack.Screen name="first-days" />
        <Stack.Screen name="profile/[page]" />
      </Stack.Protected>
    </Stack>
  );
}

const noChanges = () => () => {};

/**
 * False in the static web export and in the browser's first render, which have to match.
 * The export knows neither the language nor what is stored, so it holds no screen; the
 * app renders right after. iOS and Android have no export and render at once.
 */
function useCanRender(): boolean {
  return useSyncExternalStore(
    noChanges,
    () => true,
    () => Platform.OS !== "web",
  );
}

export default function RootLayout() {
  const canRender = useCanRender();
  const [loaded, error] = useFonts(fontMap);
  // A font that fails to load must not block the app: the system font stands in.
  const ready = loaded || error !== null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  // Web renders at once and swaps the font in (`font-display: swap`).
  if (!canRender || (!ready && Platform.OS !== "web")) return null;
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <UsageTracker />
      <Routes />
    </AppProviders>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
});
