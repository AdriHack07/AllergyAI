/**
 * "Clear Bloom" design tokens (docs/design/DESIGN-SYSTEM.md §1 and §3, DECISIONS D19).
 * Components read colours through `useTheme()` / `useStyles()`.
 */
export const lightColors = {
  bg: "#F3F2EE",
  surface: "#FFFFFF",
  /** On top of `fill`: the chosen segment. */
  raised: "#FFFFFF",
  text: "#1C1C1E",
  textSecondary: "#6C6C70",
  primary: "#1E7A52",
  onPrimary: "#FFFFFF",
  primarySoft: "#E2F0E8",
  onPrimarySoft: "#145238",
  fill: "#E5E4E0",
  separator: "#E6E4DF",
  neutralBadge: "#ECEBE7",
  onNeutralBadge: "#55555A",
  danger: "#C42B1C",
  dangerSoft: "#FDE7E4",
  dangerFill: "#B42318",
  onDangerFill: "#FFFFFF",
  chevron: "#BDBDC2",
  focus: "#E8A400",
  scrim: "#00000066",
  backdrop: "#D8E8DF",
  /** Bars that count days with symptoms. Green stays for what can be tapped. */
  symptoms: "#C4623A",
} as const;

export type ThemeColors = Record<keyof typeof lightColors, string>;

export const darkColors: ThemeColors = {
  bg: "#121412",
  surface: "#1E211F",
  raised: "#3A3F3C",
  text: "#F2F2EE",
  textSecondary: "#A8ADA8",
  primary: "#5CC08F",
  onPrimary: "#08261A",
  primarySoft: "#1F3B2E",
  onPrimarySoft: "#CDEBDC",
  fill: "#2A2D2B",
  separator: "#2E322F",
  neutralBadge: "#2A2D2B",
  onNeutralBadge: "#C9CCC9",
  danger: "#FF8A7A",
  dangerSoft: "#3A1F1B",
  dangerFill: "#B42318",
  onDangerFill: "#FFFFFF",
  chevron: "#5A5E5B",
  focus: "#F5C451",
  scrim: "#00000099",
  backdrop: "#0A1510",
  symptoms: "#E9935F",
};

/** The flower and the faces: fixed picture colours, the same in both schemes. */
export const illustration = {
  petalLight: "#FFFFFF",
  petalDark: "#F7EBC1",
  pollen: "#F2C94C",
  ink: "#3B2F08",
  nose: "#E0694A",
  tear: "#7CC4E8",
  leaf: "#5FAE86",
} as const;

export interface SeverityColors {
  fill: string;
  text: string;
}

/** Index = severity level: 0 fine, 1 a bit, 2 bad, 3 awful (FLOW-V2.md §3). */
export type SeverityScale = readonly [
  SeverityColors,
  SeverityColors,
  SeverityColors,
  SeverityColors,
];

export const lightSeverity: SeverityScale = [
  { fill: "#FBE7A6", text: "#4A3A05" },
  { fill: "#F6C48F", text: "#3F2408" },
  { fill: "#E58F62", text: "#2B1205" },
  { fill: "#96432A", text: "#FFFFFF" },
];

export const darkSeverity: SeverityScale = [
  { fill: "#4A4326", text: "#FBE7A6" },
  { fill: "#70482A", text: "#FBE3CC" },
  { fill: "#D9855A", text: "#2B1205" },
  { fill: "#F6C9AE", text: "#3A1608" },
];

/** The only spacing steps the spec allows (4 pt grid). */
export const spacingSteps = [2, 4, 8, 10, 12, 14, 16, 20, 24, 26] as const;

export const radii = {
  group: 22,
  symptomCard: 24,
  iconBadge: 8,
  note: 18,
  full: 9999,
} as const;

/** Minimum heights; content may grow with dynamic type. */
export const heights = {
  listRow: 48,
  symptomCard: 88,
  severityPill: 44,
  primaryButton: 52,
  filterChip: 34,
  tabBar: 62,
} as const;

/** The only shadows in the app (spec §3), as `boxShadow` style values. */
export const lightShadows = {
  tabBar: "0px 8px 24px rgba(28, 28, 30, 0.12)",
  primaryButton: "0px 6px 16px rgba(30, 122, 82, 0.3)",
  segment: "0px 2px 6px rgba(28, 28, 30, 0.12)",
} as const;

export type ThemeShadows = Record<keyof typeof lightShadows, string>;

export const darkShadows: ThemeShadows = {
  tabBar: "0px 8px 24px rgba(0, 0, 0, 0.5)",
  primaryButton: "0px 6px 16px rgba(92, 192, 143, 0.25)",
  segment: "0px 2px 6px rgba(0, 0, 0, 0.4)",
};

export interface Theme {
  scheme: "light" | "dark";
  colors: ThemeColors;
  severity: SeverityScale;
  shadows: ThemeShadows;
}

export const themes: Record<Theme["scheme"], Theme> = {
  light: {
    scheme: "light",
    colors: lightColors,
    severity: lightSeverity,
    shadows: lightShadows,
  },
  dark: {
    scheme: "dark",
    colors: darkColors,
    severity: darkSeverity,
    shadows: darkShadows,
  },
};

/** Minimum touch target in points (CLAUDE.md accessibility rules). */
export const MIN_TOUCH_TARGET = 44;

/** Pressable state on web (react-native-web also reports keyboard focus). */
export interface PressState {
  pressed: boolean;
  focused?: boolean;
}
