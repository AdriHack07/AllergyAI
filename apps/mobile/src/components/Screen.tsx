import Head from "expo-router/head";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "../theme/tokens";
import { Text } from "./Text";

interface ScreenProps {
  title: string;
  /** Rendered before everything else, including the title (emergency banner). */
  banner?: ReactNode;
  children?: ReactNode;
}

export function Screen({ title, banner, children }: ScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <Head>
        <title>{title}</title>
      </Head>
      <ScrollView contentContainerStyle={styles.content}>
        {banner}
        <Text
          variant="largeTitle"
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  title: { color: colors.text },
});
