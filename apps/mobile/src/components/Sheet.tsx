import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { focusRing } from "../theme/focusRing";
import { useReducedMotion } from "../theme/motion";
import { MIN_TOUCH_TARGET, type PressState, type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon } from "./Icon";
import { Text } from "./Text";

/** Dragging the sheet down this far, or flicking it, closes it. */
export const DRAG_CLOSE = 90;
const nativeDriver = Platform.OS !== "web";

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  /** Above the title and outside the scrolling part (emergency message). */
  banner?: ReactNode;
  /** Decorative content in the free space above the sheet; the page behind is hidden. */
  above?: ReactNode;
  /** True while another sheet lies on top, so assistive tech skips this one. */
  covered?: boolean;
  /** Shown before the title, e.g. the "Saved" check. */
  titleIcon?: ReactNode;
  children: ReactNode;
  testID?: string;
}

/**
 * Bottom sheet (FLOW-V2.md §4). Closes with the x, a drag down, a tap outside, and
 * Escape or the system back gesture. The modal keeps focus inside and gives it back.
 */
export function Sheet({ open, ...props }: SheetProps) {
  // Unmounted while closed, so every opening starts from a clean state.
  return open ? <OpenSheet {...props} /> : null;
}

function OpenSheet({
  title,
  onClose,
  banner,
  above,
  covered = false,
  titleIcon,
  children,
  testID,
}: Omit<SheetProps, "open">) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [offset] = useState(() => new Animated.Value(reduced ? 0 : height));

  useEffect(() => {
    if (reduced) offset.setValue(0);
    else
      Animated.spring(offset, {
        toValue: 0,
        tension: 90,
        friction: 14,
        useNativeDriver: nativeDriver,
      }).start();
  }, [offset, reduced]);

  const drag = useMemo(() => {
    const settle = () => {
      Animated.spring(offset, {
        toValue: 0,
        useNativeDriver: nativeDriver,
      }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        offset.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > DRAG_CLOSE || g.vy > 0.8) onClose();
        else settle();
      },
      // The system took the gesture over: don't leave the sheet half-way.
      onPanResponderTerminate: settle,
    });
  }, [offset, onClose]);

  return (
    <Modal
      transparent
      visible
      animationType="none"
      onRequestClose={onClose}
      testID="sheet-modal"
      // react-native-web puts these on its own dialog element.
      {...(Platform.OS === "web"
        ? { "aria-label": title, "aria-hidden": covered || undefined }
        : {})}
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* The x does the same, so the scrim stays out of the tab order. */}
        <Pressable
          style={[styles.scrim, above !== undefined && styles.backdrop]}
          onPress={onClose}
          tabIndex={-1}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="sheet-scrim"
        />
        {above !== undefined && (
          <View
            style={[styles.above, { paddingTop: insets.top + 12 }]}
            pointerEvents="none"
          >
            {above}
          </View>
        )}
        <Animated.View
          {...(Platform.OS === "web"
            ? {}
            : { role: "dialog" as const, "aria-label": title })}
          accessibilityViewIsModal
          testID={testID}
          style={[
            styles.sheet,
            { maxHeight: height * 0.94, transform: [{ translateY: offset }] },
          ]}
        >
          {banner !== undefined && banner !== null && (
            <View style={styles.banner}>{banner}</View>
          )}
          <View {...drag.panHandlers} testID="sheet-grab">
            <View style={styles.grabber} />
            <View style={styles.header}>
              <View style={styles.titleRow}>
                {titleIcon}
                <Text
                  variant="largeTitle"
                  role="heading"
                  aria-level={2}
                  style={styles.title}
                  maxFontSizeMultiplier={1.6}
                >
                  {title}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("common.close")}
                onPress={onClose}
                testID="sheet-close"
                style={({ focused }: PressState) => [
                  styles.close,
                  focused && focusRing(colors.focus),
                ]}
              >
                <View style={styles.closeDot}>
                  <Icon name="close" size={16} />
                </View>
              </Pressable>
            </View>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(20, insets.bottom) },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, justifyContent: "flex-end" },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
    // The page behind disappears, so only the flower and the sheet are left.
    backdrop: { backgroundColor: colors.backdrop },
    above: { flex: 1, minHeight: 0, overflow: "hidden", paddingHorizontal: 16 },
    sheet: {
      width: "100%",
      maxWidth: 560,
      alignSelf: "center",
      flexShrink: 0,
      backgroundColor: colors.bg,
      borderTopLeftRadius: 34,
      borderTopRightRadius: 34,
    },
    banner: { padding: 16, paddingBottom: 0 },
    grabber: {
      width: 38,
      height: 5,
      borderRadius: 9,
      marginTop: 8,
      alignSelf: "center",
      backgroundColor: colors.chevron,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: 20,
      paddingRight: 12,
      paddingTop: 4,
    },
    titleRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
    // Selecting the title with a mouse would cancel the drag on web.
    title: { fontSize: 24, lineHeight: 30, flexShrink: 1, userSelect: "none" },
    close: {
      width: MIN_TOUCH_TARGET,
      height: MIN_TOUCH_TARGET,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    closeDot: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.fill,
    },
    scroll: { flexGrow: 0 },
    content: { paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  });
