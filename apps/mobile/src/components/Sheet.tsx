import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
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
import { fitTitleSize } from "./LargeTitle";
import { Text } from "./Text";

/** Dragging the sheet down this far, or flicking it, closes it. */
export const DRAG_CLOSE = 90;
const nativeDriver = Platform.OS !== "web";
/**
 * Below this window height, counted in text lines' worth (height / text size), a
 * pinned emergency message would push the rest of the sheet off the screen.
 */
export const MIN_HEIGHT_FOR_PINNED_BANNER = 600;
const TITLE_SIZE = 24;
const CLOSE_MS = 200;

const CloseSheet = createContext<() => void>(() => undefined);
/** For a button inside a sheet that closes it the way the x does. */
export const useCloseSheet = () => useContext(CloseSheet);

interface SheetProps {
  open: boolean;
  title: string;
  /** Once it has slid out of view. */
  onClose: () => void;
  /** At once on closing, before it slides out: the place to keep what was entered. */
  onDismiss?: () => void;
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
  onDismiss,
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
  const { width, height, fontScale } = useWindowDimensions();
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

  const [closing, setClosing] = useState(false);
  // Latest handlers, so a parent rendering anew does not restart a drag.
  const handlers = useRef({ onClose, onDismiss });
  useEffect(() => {
    handlers.current = { onClose, onDismiss };
  });
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const started = useRef(false);
  const dismiss = useCallback(() => {
    if (started.current) return;
    started.current = true;
    handlers.current.onDismiss?.();
    if (reduced) {
      handlers.current.onClose();
      return;
    }
    setClosing(true);
    Animated.timing(offset, {
      toValue: height,
      duration: CLOSE_MS,
      easing: (time) => time * time,
      useNativeDriver: nativeDriver,
    }).start(() => {
      // Taken away meanwhile, e.g. for an emergency message: nothing left to close.
      if (!gone.current) handlers.current.onClose();
    });
  }, [height, offset, reduced]);
  const shade = offset.interpolate({
    inputRange: [0, Math.max(1, height)],
    outputRange: [1, 0],
    extrapolate: "clamp",
  });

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
        if (g.dy > DRAG_CLOSE || g.vy > 0.8) dismiss();
        else settle();
      },
      // The system took the gesture over: don't leave the sheet half-way.
      onPanResponderTerminate: settle,
    });
  }, [offset, dismiss]);

  const hasBanner = banner !== undefined && banner !== null;
  // Then the message, the title and the content scroll as one, message first.
  const bannerScrolls =
    hasBanner && height / fontScale < MIN_HEIGHT_FOR_PINNED_BANNER;
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    // A message that has just appeared must be what is on screen.
    if (hasBanner) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [hasBanner]);
  // Long words shrink instead of running under the close button.
  const titleSize = Math.min(
    TITLE_SIZE,
    fitTitleSize(title, width - 36, Math.min(fontScale, 1.6)),
  );
  const bannerView = hasBanner ? (
    <View style={styles.banner}>{banner}</View>
  ) : null;
  const header = (
    <View {...drag.panHandlers} testID="sheet-grab">
      <View style={styles.grabber} />
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {titleIcon}
          <Text
            variant="largeTitle"
            role="heading"
            aria-level={2}
            style={[
              styles.title,
              { fontSize: titleSize, lineHeight: titleSize + 6 },
            ]}
            maxFontSizeMultiplier={1.6}
          >
            {title}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          onPress={dismiss}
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
  );

  return (
    <Modal
      transparent
      visible
      animationType="none"
      onRequestClose={dismiss}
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
        <Animated.View
          style={[
            styles.scrim,
            above !== undefined && styles.backdrop,
            { opacity: shade },
          ]}
          pointerEvents="none"
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
          tabIndex={-1}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="sheet-scrim"
        />
        {above !== undefined && (
          <Animated.View
            style={[
              styles.above,
              { paddingTop: insets.top + 12, opacity: shade },
            ]}
            pointerEvents="none"
          >
            {above}
          </Animated.View>
        )}
        <Animated.View
          {...(Platform.OS === "web"
            ? {}
            : { role: "dialog" as const, "aria-label": title })}
          accessibilityViewIsModal
          testID={testID}
          // A tap while it leaves would change something nobody sees.
          pointerEvents={closing ? "none" : "auto"}
          style={[
            styles.sheet,
            { maxHeight: height * 0.94, transform: [{ translateY: offset }] },
          ]}
        >
          {!bannerScrolls && bannerView}
          {!bannerScrolls && header}
          <ScrollView
            ref={scroll}
            style={styles.scroll}
            contentContainerStyle={{
              paddingBottom: Math.max(20, insets.bottom),
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {bannerScrolls && bannerView}
            {bannerScrolls && header}
            <CloseSheet.Provider value={dismiss}>
              <View style={styles.content}>{children}</View>
            </CloseSheet.Provider>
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
      // Gives way to the keyboard; the content scrolls.
      flexShrink: 1,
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
    titleRow: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    // Selecting the title with a mouse would cancel the drag on web.
    title: { flexShrink: 1, userSelect: "none" },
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
