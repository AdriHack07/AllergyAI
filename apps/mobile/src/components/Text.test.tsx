import { render, screen } from "@testing-library/react-native";
import { StyleSheet, type TextStyle } from "react-native";
import { textStyle, typeScale, type TypeVariant } from "../theme/typography";
import { Text } from "./Text";

const FRAUNCES = "Fraunces_600SemiBold";
const INTER = "Inter_400Regular";
const INTER_SEMI = "Inter_600SemiBold";

// variant, size, line height, iOS family, iOS weight, Android/web family
const EXPECTED = [
  ["largeTitle", 34, 41, FRAUNCES, undefined, FRAUNCES],
  ["heroNumber", 44, 46, FRAUNCES, undefined, FRAUNCES],
  ["headline", 17, 22, undefined, "600", INTER_SEMI],
  ["body", 17, 22, undefined, "400", INTER],
  ["callout", 16, 21, undefined, "400", INTER],
  ["subhead", 15, 20, undefined, "400", INTER],
  ["footnote", 13, 18, undefined, "400", INTER],
  ["sectionHeader", 13, 18, undefined, "400", INTER],
  ["button", 17, 22, "ui-rounded", "700", "Nunito_700Bold"],
  ["tabLabel", 10, 12, undefined, "500", INTER],
] as const;

it("covers every type token", () => {
  expect(EXPECTED.map(([variant]) => variant)).toEqual(Object.keys(typeScale));
});

it.each(EXPECTED)(
  "%s maps to the right family and size per platform",
  (variant, fontSize, lineHeight, iosFamily, iosWeight, family) => {
    const ios = textStyle(variant, { os: "ios" });
    expect(ios).toMatchObject({ fontSize, lineHeight });
    expect(ios.fontFamily).toBe(iosFamily);
    expect(ios.fontWeight).toBe(iosWeight);

    const android = textStyle(variant, { os: "android" });
    expect(android).toMatchObject({ fontSize, lineHeight, fontFamily: family });
    expect(android.fontWeight).toBeUndefined();

    const web = textStyle(variant, { os: "web" });
    expect(web).toMatchObject({ fontSize, lineHeight });
    expect(web.fontFamily?.split(",")[0]).toBe(family);
  },
);

it("makes the active tab label heavier", () => {
  expect(textStyle("tabLabel", { os: "ios", active: true }).fontWeight).toBe(
    "700",
  );
  expect(
    textStyle("tabLabel", { os: "android", active: true }).fontFamily,
  ).toBe(INTER_SEMI);
});

it.each(["sectionHeader", "body"] as TypeVariant[])(
  "renders %s with font scaling on",
  async (variant) => {
    await render(<Text variant={variant}>Hello</Text>);
    const node = screen.getByText("Hello");
    expect(node.props.allowFontScaling).toBe(true);
    expect(
      StyleSheet.flatten(node.props.style as TextStyle)?.textTransform,
    ).toBe(variant === "sectionHeader" ? "uppercase" : undefined);
  },
);
