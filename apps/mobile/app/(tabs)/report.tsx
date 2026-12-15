import { useTranslation } from "react-i18next";
import { AppState } from "../../src/components/AppState";
import { Screen } from "../../src/components/Screen";
import { useConsent } from "../../src/consent";

/** Until AAI-029 builds the report, say so honestly (AAI-022). */
export default function ReportScreen() {
  const { t } = useTranslation();
  const { state } = useConsent();
  const aiConsent =
    state.status === "ready" && state.active.has("ai_processing");
  return (
    <Screen title={t("nav.report")}>
      <AppState kind={aiConsent ? "reportUnavailable" : "consentMissing"} />
    </Screen>
  );
}
