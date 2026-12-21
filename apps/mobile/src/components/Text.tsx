import { Text as NativeText, type TextProps } from "react-native";
import { textStyle, type TypeVariant } from "../theme/typography";
import { useTheme } from "../theme/useTheme";

interface Props extends TextProps {
  variant?: TypeVariant;
  /** The selected tab's label (`tabLabel` only). */
  active?: boolean;
}

/** Text in one of the type tokens. It follows the system text size (Dynamic Type). */
export function Text({ variant = "body", active, style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <NativeText
      allowFontScaling
      {...rest}
      style={[{ color: colors.text }, textStyle(variant, { active }), style]}
    />
  );
}
