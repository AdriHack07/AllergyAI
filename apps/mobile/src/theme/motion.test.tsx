import {
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { AccessibilityInfo, Animated, Platform } from "react-native";
import { I18nextProvider } from "react-i18next";
import { Chip } from "../components/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { createI18n } from "../i18n";
import { haptics, usePop, usePressScale, useReducedMotion } from "./motion";

jest.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
}));

const valueOf = (value: Animated.Value) =>
  (value as unknown as { __getValue(): number }).__getValue();

const reduceMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(on);

afterEach(() => jest.restoreAllMocks());

describe("motion (AAI-049)", () => {
  it("reduced motion: press and pop stay at their final values", async () => {
    reduceMotion(true);
    const spring = jest.spyOn(Animated, "spring");
    const { result, rerender } = await renderHook(
      (active: boolean) => ({
        reduced: useReducedMotion(),
        press: usePressScale(),
        pop: usePop(active),
      }),
      { initialProps: false },
    );
    await waitFor(() => {
      expect(result.current.reduced).toBe(true);
    });
    result.current.press.onPressIn();
    expect(valueOf(result.current.press.scale)).toBe(1);
    await rerender(true);
    expect(valueOf(result.current.pop)).toBe(1);
    expect(spring).not.toHaveBeenCalled();
  });

  it("springs when motion is allowed", async () => {
    reduceMotion(false);
    const spring = jest.spyOn(Animated, "spring");
    const { result, rerender } = await renderHook(
      (active: boolean) => ({ press: usePressScale(), pop: usePop(active) }),
      { initialProps: false },
    );
    result.current.press.onPressIn();
    await rerender(true);
    expect(spring.mock.calls.map(([, config]) => config.toValue)).toEqual([
      0.97, 1,
    ]);
  });

  it("web follows prefers-reduced-motion", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    window.matchMedia = () =>
      ({
        matches: true,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList;
    const { result } = await renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    if (original) Object.defineProperty(window, "matchMedia", original);
    else Reflect.deleteProperty(window, "matchMedia");
  });

  it("haptics are a no-op on web", () => {
    jest.replaceProperty(Platform, "OS", "web");
    haptics.selection();
    haptics.light();
    haptics.success();
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("haptics never throw when the engine fails", () => {
    jest.mocked(Haptics.selectionAsync).mockRejectedValue(new Error("none"));
    jest.mocked(Haptics.impactAsync).mockImplementation(() => {
      throw new Error("none");
    });
    jest.mocked(Haptics.notificationAsync).mockResolvedValue();
    expect(() => {
      haptics.selection();
      haptics.light();
      haptics.success();
    }).not.toThrow();
  });

  it("animated buttons and chips are pressable on the first frame", async () => {
    const onButton = jest.fn();
    const onChip = jest.fn();
    await render(
      <I18nextProvider i18n={createI18n("en")}>
        <PrimaryButton label="Save" onPress={onButton} />
        <Chip label="Dust" role="checkbox" selected={false} onPress={onChip} />
      </I18nextProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Dust" }));
    expect(onButton).toHaveBeenCalledTimes(1);
    expect(onChip).toHaveBeenCalledTimes(1);
  });
});
