import { useTranslation } from "react-i18next";
import type { IconName } from "./Icon";
import { StateMessage } from "./StateMessage";

/**
 * The app's honest states (AAI-022). Each says what happened, that nothing is guessed
 * or lost, and offers one next step. Copy lives in i18n `states.<kind>.*` (EN + DE).
 */
export const STATE_KINDS = {
  noEpisodes: "list",
  offline: "offline",
  syncFailed: "sync",
  contextUnavailable: "cloud",
  reportUnavailable: "report",
  reportLimit: "report",
  consentMissing: "lock",
} as const satisfies Record<string, IconName>;
export type StateKind = keyof typeof STATE_KINDS;

export function AppState({
  kind,
  action,
  testID,
}: {
  kind: StateKind;
  action?: { label: string; onPress: () => void };
  testID?: string;
}) {
  const { t } = useTranslation();
  return (
    <StateMessage
      icon={STATE_KINDS[kind]}
      title={t(`states.${kind}.title`)}
      body={t(`states.${kind}.body`)}
      action={action}
      testID={testID ?? `state-${kind}`}
    />
  );
}
