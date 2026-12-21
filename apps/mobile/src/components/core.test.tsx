import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { StyleSheet, type ViewStyle } from "react-native";
import { I18nextProvider } from "react-i18next";
import { createI18n } from "../i18n";
import { MIN_TOUCH_TARGET } from "../theme/tokens";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { Chip } from "./Chip";
import { ErrorFallback } from "./ErrorFallback";
import { Icon, ICON_NAMES } from "./Icon";
import { InfoNote } from "./InfoNote";
import { fitTitleSize, LargeTitle } from "./LargeTitle";
import { ListGroup, ListRow } from "./ListGroup";
import { PrimaryButton } from "./PrimaryButton";
import { ProfileCard } from "./ProfileCard";
import { SectionHeader } from "./SectionHeader";
import { StateMessage } from "./StateMessage";

const noop = () => undefined;

/** The flattened `minHeight` of the pressable with this role. */
function minHeight(role: string): number {
  const style: unknown = screen.getByRole(role).props.style;
  const flat = StyleSheet.flatten(style as ViewStyle | undefined);
  return Number(flat?.minHeight);
}

describe("core components (AAI-047)", () => {
  it.each(ICON_NAMES)("icon %s is hidden from screen readers", async (name) => {
    await render(<Icon name={name} testID="icon" />);
    expect(screen.queryByTestId("icon")).toBeNull();
    const icon = screen.getByTestId("icon", { includeHiddenElements: true });
    expect(icon.props["aria-hidden"]).toBe(true);
    expect(icon.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("LargeTitle is a header and keeps long words whole", async () => {
    await render(
      <LargeTitle title="Einstellungen" eyebrow="Hi" subtitle="Sub" />,
    );
    expect(screen.getByRole("header", { name: "Einstellungen" })).toBeTruthy();
    expect(screen.getByText("Hi")).toBeTruthy();
    expect(screen.getByText("Sub")).toBeTruthy();
    expect(fitTitleSize("Einstellungen", 390, 1)).toBe(34);
    // 200% browser zoom on a 390 pt phone, and 200% system text.
    for (const [width, scale] of [
      [195, 1],
      [390, 2],
    ] as const) {
      const size = fitTitleSize("Einstellungen", width, scale);
      expect(13 * 0.58 * size * scale).toBeLessThanOrEqual(width - 32);
    }
  });

  it("SectionHeader and InfoNote expose their text", async () => {
    await render(
      <>
        <SectionHeader title="Account" />
        <InfoNote text="Pollen is high" />
      </>,
    );
    expect(screen.getByRole("heading", { name: "Account" })).toBeTruthy();
    expect(screen.getByLabelText("Pollen is high")).toBeTruthy();
  });

  it("ProfileCard is read as one label", async () => {
    await render(<ProfileCard title="Demo" subtitle="This browser only" />);
    expect(screen.getByLabelText("Demo, This browser only")).toBeTruthy();
  });

  it("ListRow: button with selected and disabled state, or plain text", async () => {
    const press = jest.fn();
    await render(
      <ListGroup>
        <ListRow label="Language" value="English" onPress={press} selected />
        <ListRow label="Delete" icon="trash" destructive onPress={press} />
        <ListRow label="Off" onPress={press} disabled />
        <ListRow label="Units" value="Metric" />
      </ListGroup>,
    );
    const row = screen.getByRole("button", { name: "Language, English" });
    expect(row).toBeSelected();
    await fireEvent.press(row);
    expect(press).toHaveBeenCalledTimes(1);
    const off = screen.getByRole("button", { name: "Off" });
    expect(off).toBeDisabled();
    await fireEvent.press(off);
    expect(press).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Units, Metric")).toBeTruthy();
  });

  it.each(["radio", "checkbox"] as const)("Chip as %s", async (role) => {
    await render(
      <>
        <Chip role={role} label="On" selected onPress={noop} />
        <Chip
          role={role}
          label="Off"
          selected={false}
          onPress={noop}
          disabled
        />
      </>,
    );
    expect(screen.getByRole(role, { name: "On" })).toBeChecked();
    expect(screen.getByRole(role, { name: "Off" })).not.toBeChecked();
    expect(screen.getByRole(role, { name: "Off" })).toBeDisabled();
  });

  it("Checkbox is labelled, checked and can be disabled", async () => {
    const change = jest.fn();
    await render(
      <Checkbox
        label="Health data"
        note="Required"
        checked
        onChange={change}
        disabled
      />,
    );
    const box = screen.getByRole("checkbox", { name: "Health data Required" });
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    await fireEvent.press(box);
    expect(change).not.toHaveBeenCalled();
  });

  it.each([
    ["PrimaryButton", PrimaryButton],
    ["Button", Button],
  ] as const)("%s is a labelled button", async (_name, Component) => {
    await render(<Component label="Save it" onPress={noop} disabled />);
    expect(screen.getByRole("button", { name: "Save it" })).toBeDisabled();
  });

  it("StateMessage and ErrorFallback name their action", async () => {
    await render(
      <I18nextProvider i18n={createI18n("en")}>
        <StateMessage
          icon="search"
          title="Not found"
          body="Gone."
          action={{ label: "Back", onPress: noop }}
        />
        <ErrorFallback retry={noop} />
      </I18nextProvider>,
    );
    expect(screen.getByRole("heading", { name: "Not found" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  const targets: [string, string, ReactElement][] = [
    ["PrimaryButton", "button", <PrimaryButton label="a" onPress={noop} />],
    ["Button", "button", <Button label="a" variant="danger" onPress={noop} />],
    ["Chip", "radio", <Chip role="radio" label="a" selected onPress={noop} />],
    ["Checkbox", "checkbox", <Checkbox label="a" checked onChange={noop} />],
    ["ListRow", "button", <ListRow label="a" onPress={noop} />],
  ];
  it.each(targets)("%s touch target is at least 44", async (_n, role, el) => {
    // Pressable styles are functions of the press state; RN passes the result on.
    await render(el);
    expect(minHeight(role)).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });
});
