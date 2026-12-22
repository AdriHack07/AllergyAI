import { IanaTimezone, IsoDateTime } from "core";
import { z } from "zod";

/** The widget's name in app.json, also its key in the shared storage. */
export const WIDGET_NAME = "LogWidget";

/** One log made in the widget, waiting for the app to store it. */
export const WidgetLog = z.object({
  id: z.string().min(1),
  /** 0 = "Fine" (a check-in); 1 and 2 = an episode. "Awful" is only logged in the app. */
  level: z.number().int().min(0).max(2),
  /** Empty for "Fine". */
  symptom: z.string(),
  at: IsoDateTime,
  timezone: IanaTimezone.or(z.literal("")),
});
export type WidgetLog = z.infer<typeof WidgetLog>;

export interface WidgetLabels {
  title: string;
  what: string;
  other: string;
  saved: string;
  fine: string;
  again: string;
  setup: string;
  levels: string[];
}

export interface WidgetColors {
  text: string;
  muted: string;
  accent: string;
  surface: string;
  pill: string;
}

/**
 * What the app hands to the widget. It holds labels, the symptoms offered and logs that
 * wait for import. It never holds past entries, places or possible triggers. No value may
 * be null or undefined: the shared storage can't keep them.
 */
export interface LogWidgetProps {
  /** False until health-data consent is active: the widget then only opens the app. */
  ready: boolean;
  /** Buttons that work without opening the app need iOS 17. */
  interactive: boolean;
  locale: string;
  labels: WidgetLabels;
  symptoms: { code: string; label: string }[];
  /** file:// addresses, index = level. */
  faces: { light: string[]; dark: string[] };
  colors: { light: WidgetColors; dark: WidgetColors };
  step: "question" | "symptom" | "saved";
  level: number;
  savedLabel: string;
  savedTime: string;
  pending: WidgetLog[];
}

/** The part of the props that doesn't depend on the phone. */
export type WidgetContent = Omit<
  LogWidgetProps,
  "faces" | "colors" | "interactive"
>;

/** How the app reaches the widget. */
export interface WidgetBridge {
  /** Logs made in the widget since the last write. */
  readPending(): Promise<unknown[]>;
  /** Puts new content on the widget; replaces what `readPending` returns. */
  write(props: WidgetContent): Promise<void>;
}
