import { useTranslation } from "react-i18next";
import { Button } from "./Button";
import { useCloseSheet } from "./Sheet";

/** Closes the sheet it is in, unless `ready` finds something to correct first. */
export function DoneButton({ ready }: { ready?: () => boolean }) {
  const { t } = useTranslation();
  const close = useCloseSheet();
  return (
    <Button
      label={t("common.done")}
      onPress={() => {
        if (ready?.() !== false) close();
      }}
      testID="part-done"
    />
  );
}
