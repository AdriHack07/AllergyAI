import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { Notifier } from "./types";

const CHANNEL = "reminder";

/** Android 13 shows its question only once a channel exists. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: Constants.expoConfig?.name ?? CHANNEL,
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export function createNotifier(): Notifier | null {
  return {
    async ask() {
      await ensureChannel();
      const { granted } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
      return granted;
    },
    allowed: async () => (await Notifications.getPermissionsAsync()).granted,
    scheduled: async () =>
      (await Notifications.getAllScheduledNotificationsAsync()).map(
        (n) => n.identifier,
      ),
    async schedule(identifier, date, { title, body }) {
      await ensureChannel();
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: CHANNEL,
        },
      });
    },
    cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
    onOpened: (listener) => {
      const subscription =
        Notifications.addNotificationResponseReceivedListener(listener);
      return () => {
        subscription.remove();
      };
    },
    clearShown: () => Notifications.dismissAllNotificationsAsync(),
  };
}
