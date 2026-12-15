import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProviders } from "../src/AppProviders";
import { DemoBanner } from "../src/components/DemoBanner";
import { ErrorFallback } from "../src/components/ErrorFallback";

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <AppProviders>
      <ErrorFallback retry={() => void retry()} />
    </AppProviders>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <DemoBanner />
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}
