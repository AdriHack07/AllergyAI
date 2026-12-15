import { useTranslation } from "react-i18next";
import { AppState } from "../../src/components/AppState";
import { Screen } from "../../src/components/Screen";

/** Until AAI-029 builds the report, say so honestly (AAI-022). */
export default function ReportScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t("nav.report")}>
      <AppState kind="reportUnavailable" />
    </Screen>
  );
}
