import { renderHook } from "@testing-library/react-native";
import * as ReactNative from "react-native";
import { themes } from "./tokens";
import { useTheme } from "./useTheme";

afterEach(() => jest.restoreAllMocks());

it.each([
  ["dark", themes.dark],
  ["light", themes.light],
  [null, themes.light],
] as const)("follows the system scheme %s", async (scheme, theme) => {
  jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
  const { result } = await renderHook(() => useTheme());
  expect(result.current).toBe(theme);
});
