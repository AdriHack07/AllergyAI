import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState, type ReactElement } from "react";
import { AccessibilityInfo, Text } from "react-native";
import { I18nextProvider } from "react-i18next";
import { createI18n } from "../i18n";
import type { Level } from "./Face";
import { FacePicker } from "./FacePicker";
import { Flower } from "./Flower";
import { Sheet } from "./Sheet";

const show = (ui: ReactElement, locale: "en" | "de" = "en") =>
  render(<I18nextProvider i18n={createI18n(locale)}>{ui}</I18nextProvider>);

function Picker() {
  const [value, setValue] = useState<Level | null>(null);
  return (
    <FacePicker
      label="How are you feeling?"
      value={value}
      onChange={setValue}
    />
  );
}

describe("FacePicker", () => {
  it.each([
    ["en", ["Fine", "A bit", "Bad", "Awful"]],
    ["de", ["Gut", "Leicht", "Schlimm", "Furchtbar"]],
  ] as const)("shows the word next to every face (%s)", async (l, words) => {
    await show(<Picker />, l);
    for (const word of words) expect(screen.getByText(word)).toBeTruthy();
  });

  it("announces the chosen face", async () => {
    await show(<Picker />);
    await fireEvent.press(screen.getByRole("radio", { name: "Bad" }));
    expect(screen.getByRole("radio", { name: "Bad" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Fine" })).not.toBeChecked();
  });
});

describe("Flower", () => {
  it.each([0, 1, 2, 3] as const)("level %i is decorative", async (level) => {
    await show(<Flower level={level} />);
    const id = `flower-${String(level)}`;
    expect(screen.queryByTestId(id)).toBeNull();
    expect(
      screen.getByTestId(id, { includeHiddenElements: true }),
    ).toBeTruthy();
  });
});

describe("Sheet", () => {
  const sheet = (onClose: () => void) => (
    <Sheet open title="Time" onClose={onClose}>
      <Text>content</Text>
    </Sheet>
  );

  it("renders nothing while closed", async () => {
    await show(
      <Sheet open={false} title="Time" onClose={jest.fn()}>
        <Text>content</Text>
      </Sheet>,
    );
    expect(screen.queryByText("content")).toBeNull();
  });

  it("closes with the x, a tap outside, and Escape or back", async () => {
    const onClose = jest.fn();
    await show(sheet(onClose));
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await fireEvent.press(
      screen.getByTestId("sheet-scrim", { includeHiddenElements: true }),
    );
    await fireEvent(screen.getByTestId("sheet-modal"), "requestClose");
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("starts in its final position with reduced motion", async () => {
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockResolvedValue(true);
    await show(sheet(jest.fn()));
    expect(await screen.findByText("content")).toBeTruthy();
  });
});
