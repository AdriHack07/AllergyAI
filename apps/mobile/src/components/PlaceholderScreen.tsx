import { StyleSheet, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { type Theme } from "../theme/tokens";
import { useStyles } from "../theme/useStyles";
import { textStyle } from "../theme/typography";
import { Screen } from "./Screen";

export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const styles = useStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <Screen title={t(titleKey)}>
      <Text style={styles.body}>{t("placeholder.comingSoon")}</Text>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    body: { ...textStyle("body"), color: colors.textSecondary },
  });
