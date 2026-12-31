import * as modifiers from "@expo/ui/swift-ui/modifiers";
import en from "../i18n/en.json";
import { LogWidget } from "./LogWidget";
import type { LogWidgetProps } from "./types";

interface Node {
  type: string;
  props: Record<string, unknown> & { onPress?: () => Partial<LogWidgetProps> };
}

/**
 * Runs the widget the way iOS does: the build turned it into text, which is evaluated
 * with nothing but Expo UI around it. A name from the app would throw here.
 */
function render(props: LogWidgetProps, env: Record<string, unknown>): Node[] {
  const jsx = (type: string, p: Record<string, unknown>) => ({
    type,
    props: p,
  });
  const names = {
    ...modifiers,
    _jsx: jsx,
    _jsxs: jsx,
    ...Object.fromEntries(
      [
        "AccessoryWidgetBackground",
        "Button",
        "HStack",
        "Image",
        "Link",
        "Spacer",
        "Text",
        "VStack",
        "ZStack",
      ].map((n) => [n, n]),
    ),
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
  const layout = new Function(
    ...Object.keys(names),
    `"use strict"; return (${LogWidget as unknown as string});`,
  )(...Object.values(names)) as (p: unknown, e: unknown) => Node;
  const nodes: Node[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object" && "type" in n) {
      nodes.push(n as Node);
      walk((n as Node).props.children);
    }
  };
  walk(layout(props, { widgetFamily: "systemMedium", ...env }));
  return nodes;
}

const props: LogWidgetProps = {
  ready: true,
  interactive: true,
  locale: "en",
  labels: {
    title: en.log.title,
    what: en.log.what,
    other: en.log.other,
    saved: en.log.savedTitle,
    fine: en.today.fineTitle,
    again: en.widget.again,
    setup: en.widget.setup,
    levels: Object.values(en.log.severityLevel),
  },
  symptoms: [
    { code: "sneezing", label: "Sneezing" },
    { code: "runny_nose", label: "Runny nose" },
    { code: "blocked_nose", label: "Blocked nose" },
    { code: "itchy_eyes", label: "Itchy eyes" },
  ],
  faces: { light: ["l0", "l1", "l2", "l3"], dark: ["d0", "d1", "d2", "d3"] },
  colors: {
    light: { text: "", muted: "", accent: "", surface: "", pill: "" },
    dark: { text: "", muted: "", accent: "", surface: "", pill: "" },
  },
  step: "question",
  level: 0,
  savedLabel: "",
  savedTime: "",
  pending: [],
};
const texts = (nodes: Node[]) =>
  nodes.filter((n) => n.type === "Text").map((n) => n.props.children);
const press = (nodes: Node[], index: number) => {
  const change = nodes.filter((n) => n.type === "Button")[index]?.props;
  return change?.onPress?.() ?? {};
};

describe("LogWidget", () => {
  it("logs an episode with two taps, without the app", () => {
    const asked = { ...props, ...press(render(props, {}), 2) };
    expect(asked).toMatchObject({ step: "symptom", level: 2 });
    // The first button goes back to the faces, then come the symptoms.
    const saved = { ...asked, ...press(render(asked, {}), 1) };
    expect(saved.pending).toEqual([
      expect.objectContaining({ level: 2, symptom: "sneezing" }),
    ]);
    expect(texts(render(saved, {}))).toContain("Sneezing");
    expect({ ...saved, ...press(render(saved, {}), 0) }.step).toBe("question");
  });

  it("saves Fine with one tap and keeps logs that still wait", () => {
    const first = { ...props, ...press(render(props, {}), 0) };
    const second = { ...first, step: "question" as const };
    expect(press(render(second, {}), 0).pending).toHaveLength(2);
    expect(first.pending[0]).toMatchObject({ level: 0, symptom: "" });
  });

  it("opens the app for Awful and Other, where red flags are checked", () => {
    const links = (p: LogWidgetProps) =>
      render(p, {})
        .filter((n) => n.type === "Link")
        .map((n) => n.props.destination);
    expect(links(props)).toEqual(["allergyai://log?level=3"]);
    expect(links({ ...props, step: "symptom", level: 1 })).toEqual([
      "allergyai://log?level=1",
    ]);
  });

  it("only opens the app without consent, in small and on the Lock Screen", () => {
    for (const [p, env] of [
      [{ ...props, ready: false }, {}],
      [props, { widgetFamily: "systemSmall" }],
      [props, { widgetFamily: "accessoryCircular" }],
    ] as const) {
      const nodes = render(p, env);
      expect(nodes.some((n) => n.type === "Button")).toBe(false);
      expect(JSON.stringify(nodes[0]?.props.modifiers)).toContain(
        "allergyai://log",
      );
    }
    expect(texts(render({ ...props, ready: false }, {}))).toEqual([
      en.widget.setup,
    ]);
  });

  it("uses links instead of buttons before iOS 17", () => {
    const nodes = render({ ...props, interactive: false }, {});
    expect(nodes.filter((n) => n.type === "Link")).toHaveLength(4);
    expect(nodes.some((n) => n.type === "Button")).toBe(false);
  });

  it("never returns null or undefined, which the shared storage can't keep", () => {
    const states = [
      press(render(props, {}), 0),
      press(render(props, {}), 1),
      press(render({ ...props, step: "symptom", level: 1 }, {}), 2),
    ];
    for (const state of states)
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    expect(JSON.stringify(states)).not.toContain("null");
  });

  it("uses the dark faces in dark mode", () => {
    const images = render(props, { colorScheme: "dark" })
      .filter((n) => n.type === "Image")
      .map((n) => n.props.uiImage);
    expect(images).toEqual(["d0", "d1", "d2", "d3"]);
  });
});
