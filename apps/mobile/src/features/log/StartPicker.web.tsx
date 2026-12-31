import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../../components/Text";
import { heights, radii, type Theme } from "../../theme/tokens";
import { textStyle, typeScale } from "../../theme/typography";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { formatLocalDateTime } from "./form";
import type { StartPickerProps } from "./StartPicker";

/** The browser's own date and time field; phones open their system picker for it. */
export function StartPicker({ value, shown, onChange }: StartPickerProps) {
  const styles = useStyles(makeStyles);
  const { colors, scheme } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{t("log.exactStart")}</Text>
      <input
        type="datetime-local"
        aria-label={t("log.exactStart")}
        value={(value || formatLocalDateTime(shown)).replace(" ", "T")}
        max={formatLocalDateTime(new Date()).replace(" ", "T")}
        onChange={(e) => {
          onChange(e.currentTarget.value.replace("T", " "));
        }}
        data-testid="custom-start"
        style={{
          fontSize: typeScale.body.fontSize,
          fontFamily: String(textStyle("body").fontFamily),
          minHeight: 44,
          minWidth: 0,
          maxWidth: "100%",
          boxSizing: "border-box",
          border: 0,
          borderRadius: 10,
          padding: "0 10px",
          color: colors.text,
          backgroundColor: colors.fill,
          colorScheme: scheme,
        }}
      />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: heights.listRow,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radii.group,
      backgroundColor: colors.surface,
    },
    label: { color: colors.text },
  });
