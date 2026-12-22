import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ListRow } from "../components/ListGroup";
import { usePremium } from ".";

/** Settings row: shows the state and opens the paywall, where Premium is managed too. */
export function PremiumRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status } = usePremium();
  return (
    <ListRow
      icon="flower"
      label={t("premium.row")}
      value={t(status === "unlocked" ? "premium.active" : "premium.inactive")}
      onPress={() => {
        router.push("/paywall");
      }}
      testID="premium-row"
    />
  );
}
