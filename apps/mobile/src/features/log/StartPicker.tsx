import { TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import { Text } from "../../components/Text";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/tokens";
import { textStyle } from "../../theme/typography";
import { useStyles } from "../../theme/useStyles";

export interface StartPickerProps {
  /** "YYYY-MM-DD HH:MM", or "" while one of the quick choices counts. */
  value: string;
  /** What the quick choice means, shown until another time is picked. */
  shown: Date;
  onChange: (value: string) => void;
}

/** Android, not released yet: typed. iOS and web have their own pickers beside this file. */
export function StartPicker({ value, onChange }: StartPickerProps) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <>
      <Text variant="subhead" style={styles.label}>
        {t("log.customStart")}
      </Text>
      <TextInput
        accessibilityLabel={t("log.customStart")}
        value={value}
        onChangeText={onChange}
        style={styles.input}
        testID="custom-start"
      />
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    label: { color: colors.textSecondary },
    input: {
      ...textStyle("body"),
      minHeight: 48,
      borderRadius: 14,
      paddingHorizontal: 16,
      color: colors.text,
      backgroundColor: colors.surface,
    },
  });
