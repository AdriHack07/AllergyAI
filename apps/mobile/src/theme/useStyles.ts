import { useMemo } from "react";
import type { Theme } from "./tokens";
import { useTheme } from "./useTheme";

/** Styles for the current colour scheme. Pass a factory declared at module level. */
export function useStyles<T>(makeStyles: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => makeStyles(theme), [makeStyles, theme]);
}
