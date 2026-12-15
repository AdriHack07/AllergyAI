// Neutral placeholder design tokens (DECISIONS "What only Adrien supplies" #11: brand inputs pending).
export const colors = {
  background: "#FFFFFF",
  surface: "#F4F5F7",
  text: "#14171F",
  textMuted: "#4A5160",
  primary: "#1F5FAD",
  onPrimary: "#FFFFFF",
  danger: "#B3261E",
  onDanger: "#FFFFFF",
  border: "#C9CED6",
  selected: "#E3ECF8",
  focus: "#E8A400",
  success: "#1E6B34",
  demo: "#5B3E96",
  onDemo: "#FFFFFF",
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const typography = {
  title: { fontSize: 24, fontWeight: "700" },
  body: { fontSize: 16, fontWeight: "400" },
  label: { fontSize: 14, fontWeight: "600" },
} as const;

/** Minimum touch target in points (CLAUDE.md accessibility rules). */
export const MIN_TOUCH_TARGET = 44;

/** Pressable state on web (react-native-web also reports keyboard focus). */
export interface PressState {
  pressed: boolean;
  focused?: boolean;
}
