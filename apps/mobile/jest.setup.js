/* global jest */
// Safe-area insets for component tests (the native module is absent in Jest).
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
// Phone storage is native SQLite; Jest tests pass their own stores or use memory.
jest.mock("expo-sqlite/localStorage/install", () => ({}));

// The App Store module is native; purchase logic is tested with a fake (premium/*.test.ts).
jest.mock("expo-iap", () => ({}));

// Notifications are native; reminder logic is tested with a fake (reminders/*.test.ts).
jest.mock("expo-notifications", () => ({
  requestPermissionsAsync: () => Promise.resolve({ granted: true }),
  getPermissionsAsync: () => Promise.resolve({ granted: false }),
  getAllScheduledNotificationsAsync: () => Promise.resolve([]),
  scheduleNotificationAsync: () => Promise.resolve(""),
  cancelScheduledNotificationAsync: () => Promise.resolve(),
  dismissAllNotificationsAsync: () => Promise.resolve(),
  addNotificationResponseReceivedListener: () => ({ remove: () => undefined }),
}));

// The widget lives outside the app and needs the native build; tests pass their own bridge.
jest.mock("expo-widgets", () => ({ widgetsDirectory: "" }));
