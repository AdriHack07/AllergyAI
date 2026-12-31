import { Asset } from "expo-asset";
import { Directory, File } from "expo-file-system";
import { createWidget, widgetsDirectory } from "expo-widgets";
import { Platform } from "react-native";
import { darkColors, lightColors, type ThemeColors } from "../theme/tokens";
import { LogWidget } from "./LogWidget";
import {
  WIDGET_NAME,
  type LogWidgetProps,
  type WidgetBridge,
  type WidgetColors,
  type WidgetLog,
} from "./types";

/* eslint-disable @typescript-eslint/no-require-imports -- Metro finds images by require() */
const FACES = {
  light: [
    require("../../assets/faces/light-0.png") as number,
    require("../../assets/faces/light-1.png") as number,
    require("../../assets/faces/light-2.png") as number,
    require("../../assets/faces/light-3.png") as number,
  ],
  dark: [
    require("../../assets/faces/dark-0.png") as number,
    require("../../assets/faces/dark-1.png") as number,
    require("../../assets/faces/dark-2.png") as number,
    require("../../assets/faces/dark-3.png") as number,
  ],
};
/* eslint-enable @typescript-eslint/no-require-imports */

const pick = (c: ThemeColors, pill: string): WidgetColors => ({
  text: c.text,
  muted: c.textSecondary,
  accent: c.primary,
  surface: c.surface,
  pill,
});
const WIDGET_COLORS = {
  light: pick(lightColors, lightColors.bg),
  dark: pick(darkColors, darkColors.fill),
};

/** The widget can't read the app's own files, so the faces go to the shared folder. */
async function shareFaces(): Promise<LogWidgetProps["faces"]> {
  const folder = new Directory(widgetsDirectory);
  const share = (scheme: "light" | "dark") =>
    Promise.all(
      FACES[scheme].map(async (module, level) => {
        const target = new File(folder, `${scheme}-${String(level)}.png`);
        const asset = await Asset.fromModule(module).downloadAsync();
        if (asset.localUri !== null)
          await target.write(await new File(asset.localUri).bytes());
        return target.uri;
      }),
    );
  return { light: await share("light"), dark: await share("dark") };
}

/** After this long without a tap in the widget it asks again instead of showing "Saved". */
const RESET_MS = 60 * 60 * 1000;
const RESETS = 72;

export function createWidgetBridge(): WidgetBridge | null {
  // No shared folder means a build without the widget (for example a plain test build).
  if (!widgetsDirectory) return null;
  const widget = createWidget<LogWidgetProps>(WIDGET_NAME, LogWidget);
  let faces: Promise<LogWidgetProps["faces"]> | null = null;
  return {
    async readPending() {
      const byId = new Map<string, WidgetLog>();
      for (const { props } of await widget.getTimeline())
        for (const log of props.pending) byId.set(log.id, log);
      return [...byId.values()];
    },
    async write(content) {
      faces ??= shareFaces();
      const props: LogWidgetProps = {
        ...content,
        faces: await faces,
        colors: WIDGET_COLORS,
        interactive: Number.parseInt(String(Platform.Version), 10) >= 17,
      };
      // A tap changes only the entry on screen, so the next entry shows the question again.
      const start = Date.now();
      widget.updateTimeline(
        Array.from({ length: RESETS }, (_, i) => ({
          date: new Date(start + i * RESET_MS),
          props,
        })),
      );
    },
  };
}
