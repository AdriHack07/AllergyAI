import Head from "expo-router/head";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { LargeTitle } from "./LargeTitle";

interface ScreenProps {
  title: string;
  /** Rendered before everything else, including the title (emergency banner). */
  banner?: ReactNode;
  children?: ReactNode;
}

export function Screen({ title, banner, children }: ScreenProps) {
  const styles = useStyles(makeStyles);
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <Head>
        <title>{title}</title>
      </Head>
      <ScrollView contentContainerStyle={styles.content}>
        {banner}
        <LargeTitle title={title} />
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 16 },
  });
