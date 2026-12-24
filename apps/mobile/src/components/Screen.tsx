import Head from "expo-router/head";
import { useContext, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { heights, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { BackButton } from "./BackButton";
import { DemoMarker } from "./DemoMarker";
import { LargeTitle } from "./LargeTitle";
import { TAB_BAR_HEIGHT, tabBarBottom, TabBarSpace } from "./TabBar";

export interface ScreenBack {
  /** Where it leads, e.g. the tab this screen was opened from. */
  label: string;
  onPress: () => void;
}

interface ScreenProps {
  title: string;
  /** Rendered before everything else, including the title (emergency banner). */
  banner?: ReactNode;
  /** Back button above the title, for screens outside the tab bar. */
  back?: ScreenBack;
  children?: ReactNode;
  eyebrow?: string;
  subtitle?: string;
  /** Replaces the large title, for screens whose title does something (History). */
  header?: ReactNode;
  /** Visible title when it differs from the document title. */
  heading?: string;
  /** Floats 12 above the tab bar (the Log screen's main action). */
  footer?: ReactNode;
  /** Content spreads over the screen's height and scrolls only when it can't fit. */
  fill?: boolean;
}

export function Screen({
  title,
  banner,
  back,
  children,
  eyebrow,
  subtitle,
  heading = title,
  header,
  footer,
  fill = false,
}: ScreenProps) {
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const tabBar = useContext(TabBarSpace);
  const below = tabBar
    ? TAB_BAR_HEIGHT + tabBarBottom(insets.bottom)
    : insets.bottom;
  // Content scrolls clear of the floating tab bar (or home indicator) and footer.
  const bottom = below + 16 + (footer ? heights.primaryButton + 12 : 0);
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <Head>
        <title>{title}</title>
      </Head>
      <ScrollView
        // Otherwise the first tap on a search result only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          fill && styles.fill,
          { paddingBottom: bottom },
        ]}
      >
        {banner}
        {back && <BackButton {...back} />}
        <DemoMarker />
        {header ?? (
          <LargeTitle title={heading} eyebrow={eyebrow} subtitle={subtitle} />
        )}
        {children}
      </ScrollView>
      {footer !== undefined && (
        <View style={[styles.footer, { bottom: below + 12 }]}>{footer}</View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
    fill: { flexGrow: 1 },
    footer: { position: "absolute", left: 16, right: 16, gap: 8 },
  });
