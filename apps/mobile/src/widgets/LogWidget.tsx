import {
  AccessoryWidgetBackground,
  Button,
  HStack,
  Image,
  Link,
  Spacer,
  Text,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  background,
  buttonStyle,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
  resizable,
  shapes,
  widgetAccentedRenderingMode,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import type { WidgetEnvironment } from "expo-widgets";
import type { LogWidgetProps, WidgetLog } from "./types";

/**
 * The Home Screen and Lock Screen widget. The build turns this function into text that iOS
 * runs outside the app, so it can only use its arguments and Expo UI: no imports from the
 * app, no constants from this file. A button returns the props it changes.
 *
 * "Awful" and "Other" open the app, because only the app checks for red flags.
 */
export function LogWidget(props: LogWidgetProps, env: WidgetEnvironment) {
  "widget";
  const family = env.widgetFamily;
  const app = "allergyai://log";
  if (family === "accessoryCircular") {
    return (
      <ZStack
        modifiers={[
          widgetURL(app),
          accessibilityLabel(props.labels.title),
          containerBackground("clear", "widget"),
        ]}
      >
        <AccessoryWidgetBackground />
        <Image systemName="face.smiling" size={28} />
      </ZStack>
    );
  }

  const dark = env.colorScheme === "dark";
  const colors = dark ? props.colors.dark : props.colors.light;
  const paper = containerBackground(colors.surface, "widget");
  const files = dark ? props.faces.dark : props.faces.light;
  const face = (level: number, size: number) => (
    <Image
      uiImage={files[level] ?? ""}
      modifiers={[
        resizable(),
        widgetAccentedRenderingMode("fullColor"),
        frame({ width: size, height: size }),
      ]}
    />
  );
  const title = (text: string) => (
    <Text
      modifiers={[
        font({ size: 18, weight: "semibold", design: "serif" }),
        foregroundStyle(colors.text),
        lineLimit(1),
        minimumScaleFactor(0.7),
      ]}
    >
      {text}
    </Text>
  );

  if (!props.ready || family === "systemSmall") {
    return (
      <VStack spacing={10} modifiers={[widgetURL(app), paper]}>
        {face(0, 64)}
        <Text
          modifiers={[
            font({ size: 16, weight: "semibold", design: "serif" }),
            foregroundStyle(colors.text),
            lineLimit(2),
            minimumScaleFactor(0.7),
          ]}
        >
          {props.ready ? props.labels.title : props.labels.setup}
        </Text>
      </VStack>
    );
  }

  const save = (level: number, symptom: string, label: string) => {
    const now = new Date();
    let timezone = "";
    let time = now.toTimeString().slice(0, 5);
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      time = now.toLocaleTimeString(props.locale, {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      // Without Intl the app fills in the time zone when it imports the entry.
    }
    const log: WidgetLog = {
      id: `widget-${String(now.getTime())}`,
      level,
      symptom,
      at: now.toISOString(),
      timezone,
    };
    return {
      step: "saved" as const,
      level,
      savedLabel: label,
      savedTime: time,
      pending: [...props.pending, log],
    };
  };

  if (props.step === "saved") {
    return (
      <HStack spacing={16} modifiers={[widgetURL(app), paper]}>
        {face(props.level, 72)}
        <VStack alignment="leading" spacing={4}>
          <Text modifiers={[font({ size: 14 }), foregroundStyle(colors.muted)]}>
            {`${props.labels.saved}, ${props.savedTime}`}
          </Text>
          {title(props.savedLabel)}
          <Button
            onPress={() => ({ step: "question" })}
            modifiers={[buttonStyle("plain")]}
          >
            <Text
              modifiers={[
                font({ size: 15, weight: "medium" }),
                foregroundStyle(colors.accent),
                frame({ minHeight: 44, alignment: "leading" }),
              ]}
            >
              {props.labels.again}
            </Text>
          </Button>
        </VStack>
        <Spacer />
      </HStack>
    );
  }

  if (props.step === "symptom") {
    const chip = (text: string) => (
      <Text
        modifiers={[
          font({ size: 15, weight: "medium" }),
          foregroundStyle(colors.text),
          lineLimit(1),
          minimumScaleFactor(0.7),
          padding({ horizontal: 10 }),
          frame({ maxWidth: 1000, minHeight: 44 }),
          background(colors.pill, shapes.capsule()),
        ]}
      >
        {text}
      </Text>
    );
    const symptom = (s: { code: string; label: string }) => (
      <Button
        key={s.code}
        onPress={() => save(props.level, s.code, s.label)}
        modifiers={[buttonStyle("plain")]}
      >
        {chip(s.label)}
      </Button>
    );
    return (
      <VStack alignment="leading" spacing={8} modifiers={[paper]}>
        <HStack spacing={8}>
          <Button
            onPress={() => ({ step: "question" })}
            modifiers={[
              buttonStyle("plain"),
              accessibilityLabel(props.labels.levels[props.level] ?? ""),
            ]}
          >
            {face(props.level, 28)}
          </Button>
          {title(props.labels.what)}
          <Spacer />
          <Link destination={`${app}?level=${String(props.level)}`}>
            <Text
              modifiers={[
                font({ size: 15, weight: "medium" }),
                foregroundStyle(colors.accent),
              ]}
            >
              {props.labels.other}
            </Text>
          </Link>
        </HStack>
        <HStack spacing={8}>{props.symptoms.slice(0, 2).map(symptom)}</HStack>
        <HStack spacing={8}>{props.symptoms.slice(2, 4).map(symptom)}</HStack>
      </VStack>
    );
  }

  const choice = (level: number) => {
    const word = props.labels.levels[level] ?? "";
    const content = (
      <VStack spacing={6} modifiers={[frame({ maxWidth: 1000 })]}>
        {face(level, 56)}
        <Text
          modifiers={[
            font({ size: 14, weight: "medium" }),
            foregroundStyle(colors.text),
            lineLimit(1),
            minimumScaleFactor(0.7),
          ]}
        >
          {word}
        </Text>
      </VStack>
    );
    if (level === 3 || !props.interactive) {
      return (
        <Link
          key={`face-${String(level)}`}
          destination={`${app}?level=${String(level)}`}
          modifiers={[accessibilityLabel(word)]}
        >
          {content}
        </Link>
      );
    }
    return (
      <Button
        key={`face-${String(level)}`}
        onPress={() =>
          level === 0
            ? save(0, "", props.labels.fine)
            : { step: "symptom" as const, level }
        }
        modifiers={[buttonStyle("plain"), accessibilityLabel(word)]}
      >
        {content}
      </Button>
    );
  };
  return (
    <VStack spacing={14} modifiers={[paper]}>
      {title(props.labels.title)}
      <HStack spacing={4}>{[0, 1, 2, 3].map(choice)}</HStack>
    </VStack>
  );
}
