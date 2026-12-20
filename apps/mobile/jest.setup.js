/* global jest */
// Safe-area insets for component tests (the native module is absent in Jest).
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
