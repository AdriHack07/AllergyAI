import { themes, type Theme, type ThemeColors } from "./tokens";

type ColorName = keyof ThemeColors;

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text on background, as listed in DESIGN-SYSTEM.md §1. */
const PAIRS: readonly (readonly [ColorName, ColorName])[] = [
  ["text", "bg"],
  ["text", "surface"],
  ["text", "fill"],
  ["textSecondary", "bg"],
  ["textSecondary", "surface"],
  ["primary", "bg"],
  ["primary", "surface"],
  ["onPrimary", "primary"],
  ["onPrimarySoft", "primarySoft"],
  ["onNeutralBadge", "neutralBadge"],
  ["danger", "bg"],
  ["danger", "surface"],
  ["danger", "dangerSoft"],
  ["onDangerFill", "dangerFill"],
];

const SCHEMES: readonly Theme["scheme"][] = ["light", "dark"];

describe.each(SCHEMES)("%s theme contrast", (scheme) => {
  const { colors, severity } = themes[scheme];

  // 4.5 also covers the large-title and hero-number sizes, which only need 3.
  it.each(PAIRS)("%s on %s is at least 4.5:1", (text, background) => {
    expect(contrast(colors[text], colors[background])).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each([0, 1, 2, 3] as const)("severity %i is at least 4.5:1", (level) => {
    const { text, fill } = severity[level];
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("severity scale luminance", () => {
  const fills = (scheme: Theme["scheme"]) =>
    themes[scheme].severity.map(({ fill }) => luminance(fill));

  it("strictly decreases with severity in light mode", () => {
    const values = fills("light");
    values.slice(1).forEach((v, i) => {
      expect(v).toBeLessThan(values[i]!);
    });
  });

  it("strictly increases with severity in dark mode", () => {
    const values = fills("dark");
    values.slice(1).forEach((v, i) => {
      expect(v).toBeGreaterThan(values[i]!);
    });
  });
});
