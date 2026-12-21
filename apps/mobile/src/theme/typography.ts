/**
 * Type scale and font families (docs/design/DESIGN-SYSTEM.md §2). iOS uses the system
 * font and `ui-rounded`; Android and web use the bundled Inter and Nunito. Fraunces is
 * bundled everywhere. A bundled family carries its weight in its name, so no
 * `fontWeight` is set with it (that would add synthetic bold).
 */
import { Platform, type TextStyle } from "react-native";

export type TypeVariant =
  | "largeTitle"
  | "heroNumber"
  | "headline"
  | "body"
  | "callout"
  | "subhead"
  | "footnote"
  | "sectionHeader"
  | "button"
  | "tabLabel";

interface TypeToken {
  role: "display" | "text" | "rounded";
  fontSize: number;
  lineHeight: number;
  weight: "400" | "500" | "600" | "700";
  letterSpacing: number;
  uppercase?: boolean;
}

const token = (
  role: TypeToken["role"],
  fontSize: number,
  lineHeight: number,
  weight: TypeToken["weight"],
  letterSpacing: number,
): TypeToken => ({ role, fontSize, lineHeight, weight, letterSpacing });

export const typeScale: Record<TypeVariant, TypeToken> = {
  largeTitle: token("display", 34, 41, "600", -0.3),
  heroNumber: token("display", 44, 46, "600", -0.5),
  headline: token("text", 17, 22, "600", -0.4),
  body: token("text", 17, 22, "400", -0.4),
  callout: token("text", 16, 21, "400", -0.3),
  subhead: token("text", 15, 20, "400", -0.2),
  footnote: token("text", 13, 18, "400", 0),
  sectionHeader: { ...token("text", 13, 18, "400", 0), uppercase: true },
  button: token("rounded", 17, 22, "700", 0),
  tabLabel: token("text", 10, 12, "500", 0),
};

/** Web falls back to a system font while a bundled one is still loading. */
function bundled(family: string, fallback: string, os: string): TextStyle {
  return { fontFamily: os === "web" ? `${family}, ${fallback}` : family };
}

function fontFor(
  role: TypeToken["role"],
  weight: TypeToken["weight"],
  os: string,
): TextStyle {
  if (role === "display") return bundled("Fraunces_600SemiBold", "serif", os);
  if (os === "ios") {
    return role === "rounded"
      ? { fontFamily: "ui-rounded", fontWeight: weight }
      : { fontWeight: weight };
  }
  const fallback = "system-ui, sans-serif";
  if (role === "rounded") return bundled("Nunito_700Bold", fallback, os);
  // Only Inter 400 and 600 are bundled: 500 renders as 400, 700 as 600.
  const family = Number(weight) >= 600 ? "600SemiBold" : "400Regular";
  return bundled(`Inter_${family}`, fallback, os);
}

/** `active` only changes `tabLabel` (500 to 700); `strong` sets weight 600. */
export function textStyle(
  variant: TypeVariant,
  {
    active = false,
    strong = false,
    os = Platform.OS,
  }: { active?: boolean; strong?: boolean; os?: string } = {},
): TextStyle {
  const { role, fontSize, lineHeight, letterSpacing, uppercase, weight } =
    typeScale[variant];
  return {
    fontSize,
    lineHeight,
    letterSpacing,
    ...(uppercase && { textTransform: "uppercase" }),
    ...fontFor(
      role,
      active && variant === "tabLabel" ? "700" : strong ? "600" : weight,
      os,
    ),
  };
}
