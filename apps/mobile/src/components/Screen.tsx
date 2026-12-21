import Head from "expo-router/head";
import { useContext, type ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { DemoMarker } from "./DemoMarker";
import { LargeTitle } from "./LargeTitle";
import { TAB_BAR_HEIGHT, tabBarBottom, TabBarSpace } from "./TabBar";

interface ScreenProps {
  title: string;
  /** Rendered before everything else, including the title (emergency banner). */
  banner?: ReactNode;
  children?: ReactNode;
}

export function Screen({ title, banner, children }: ScreenProps) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  // Content scrolls clear of the floating tab bar, or of the home indicator.
  const bottom = useContext(TabBarSpace)
    ? TAB_BAR_HEIGHT + tabBarBottom(insets.bottom) + 16
    : insets.bottom + 16;
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <Head>
        <title>{title}</title>
      </Head>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
      >
        {banner}
        <DemoMarker />
        <LargeTitle title={title} />
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
  });
