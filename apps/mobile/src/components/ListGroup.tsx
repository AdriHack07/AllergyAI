import { Children, isValidElement, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { heights, radii, type PressState, type Theme } from "../theme/tokens";
import { focusRing } from "../theme/focusRing";
import { usePressScale } from "../theme/motion";
import { useStyles } from "../theme/useStyles";
import { useTheme } from "../theme/useTheme";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

/** Inset grouped list with a hairline between rows. */
export function ListGroup({
  children,
  separatorInset,
}: {
  children: ReactNode;
  /** Where the hairline starts, for rows whose label is not where ListRow's is. */
  separatorInset?: number;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.group}>
      {Children.toArray(children).map((child, index) => (
        <View key={isValidElement(child) ? child.key : index}>
          {index > 0 && (
            <View
              style={[
                styles.separator,
                isValidElement<ListRowProps>(child) &&
                  child.props.icon !== undefined &&
                  styles.separatorAfterIcon,
                separatorInset !== undefined && { marginLeft: separatorInset },
              ]}
            />
          )}
          {child}
        </View>
      ))}
    </View>
  );
}

function Badge({
  icon,
  destructive = false,
}: {
  icon: IconName;
  destructive?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, destructive && styles.dangerBadge]}>
      <Icon
        name={icon}
        size={18}
        color={destructive ? colors.danger : colors.onNeutralBadge}
      />
    </View>
  );
}

/** A group item with its controls under an icon-badge label (radios, inputs, buttons). */
export function ListSection({
  icon,
  label,
  role,
  labelTestID,
  children,
}: {
  icon: IconName;
  label?: string;
  role?: "radiogroup";
  labelTestID?: string;
  children: ReactNode;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.section} role={role} aria-label={role && label}>
      <Badge icon={icon} />
      <View style={styles.sectionBody}>
        {label !== undefined && (
          <Text style={styles.sectionLabel} testID={labelTestID}>
            {label}
          </Text>
        )}
        {children}
      </View>
    </View>
  );
}

interface ListRowProps {
  label: string;
  value?: string;
  icon?: IconName;
  destructive?: boolean;
  /** Makes the row a button with a chevron. */
  onPress?: () => void;
  selected?: boolean;
  /** One choice of several: a radio with a check mark instead of a chevron. */
  radio?: boolean;
  /** One of several that can be on together: a checkbox with the same check mark. */
  checkbox?: boolean;
  disabled?: boolean;
  testID?: string;
}

export function ListRow({
  label,
  value,
  icon,
  destructive = false,
  onPress,
  selected,
  radio = false,
  checkbox = false,
  disabled = false,
  testID,
}: ListRowProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { scale, onPressIn, onPressOut } = usePressScale();
  const choice = radio || checkbox;
  const name = value === undefined ? label : `${label}, ${value}`;
  const content = (
    <>
      {icon !== undefined && <Badge icon={icon} destructive={destructive} />}
      <View style={styles.texts}>
        <Text
          style={[
            styles.label,
            destructive && styles.dangerText,
            disabled && styles.secondary,
          ]}
        >
          {label}
        </Text>
        {value !== undefined && <Text style={styles.secondary}>{value}</Text>}
      </View>
      {selected === true && <Icon name="check" color={colors.primary} />}
      {onPress && !choice && (
        <Icon name="chevronRight" size={16} color={colors.chevron} />
      )}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} accessible aria-label={name} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        role={radio ? "radio" : checkbox ? "checkbox" : "button"}
        // With a value the two visible texts are the name, so voice control matches them.
        aria-label={value === undefined ? label : undefined}
        aria-selected={choice ? undefined : selected}
        aria-checked={choice ? selected === true : undefined}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID={testID}
        style={({ focused }: PressState) => [
          styles.row,
          focused && focusRing(colors.focus),
        ]}
      >
        {content}
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    group: {
      backgroundColor: colors.surface,
      borderRadius: radii.group,
      overflow: "hidden",
    },
    separator: {
      height: StyleSheet.hairlineWidth,
      marginLeft: 16,
      backgroundColor: colors.separator,
    },
    separatorAfterIcon: { marginLeft: 58 },
    row: {
      minHeight: heights.listRow,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    section: {
      flexDirection: "row",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    sectionBody: { flex: 1, gap: 8 },
    // Keeps the label centred on the 30 pt badge.
    sectionLabel: { color: colors.text, paddingTop: 3 },
    badge: {
      width: 30,
      height: 30,
      borderRadius: radii.iconBadge,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.neutralBadge,
    },
    dangerBadge: { backgroundColor: colors.dangerSoft },
    // Label and value wrap onto two lines when they do not fit side by side.
    texts: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: 8,
    },
    label: { color: colors.text, flexShrink: 1 },
    dangerText: { color: colors.danger },
    secondary: { color: colors.textSecondary, flexShrink: 1 },
  });
