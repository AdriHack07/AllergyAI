import DateTimePicker from "@react-native-community/datetimepicker";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../../components/Text";
import { isLocale } from "../../i18n";
import { dateTag } from "../../i18n/region";
import { heights, radii, type Theme } from "../../theme/tokens";
import { useStyles } from "../../theme/useStyles";
import { useTheme } from "../../theme/useTheme";
import { formatLocalDateTime } from "./form";
import type { StartPickerProps } from "./StartPicker";

/** The system's date and time buttons, as in Calendar. Times still to come are off. */
export function StartPicker({ shown, onChange }: StartPickerProps) {
  const styles = useStyles(makeStyles);
  const { colors, scheme } = useTheme();
  const { t, i18n } = useTranslation();
  const locale = isLocale(i18n.language) ? i18n.language : "en";
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{t("log.exactStart")}</Text>
      <DateTimePicker
        mode="datetime"
        display="compact"
        value={shown}
        maximumDate={new Date()}
        locale={dateTag(locale)}
        themeVariant={scheme}
        accentColor={colors.primary}
        onValueChange={(_, date) => {
          onChange(formatLocalDateTime(date));
        }}
        accessibilityLabel={t("log.exactStart")}
        testID="custom-start"
      />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    // The two buttons move below the label when large text leaves no room beside it.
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
