// @ts-check
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/dist-local/**",
      "**/build/**",
      "**/coverage/**",
      "**/.expo/**",
      "**/.astro/**",
      "**/playwright-report/**",
      "**/test-results/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs}"],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    // The LLM gateway and its API key are server-side only (AGENTS.md, AAI-008).
    files: ["apps/mobile/**/*.{ts,tsx,js}", "apps/web/**/*.{ts,tsx,js}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "llm",
              message: "The LLM gateway runs only in edge functions.",
            },
            {
              name: "@anthropic-ai/sdk",
              message: "The Anthropic SDK runs only server-side.",
            },
          ],
          patterns: [
            {
              group: ["llm/*", "@anthropic-ai/*"],
              message: "Server-side only.",
            },
          ],
        },
      ],
    },
  },
  {
    // Colours come from the theme tokens (AAI-047, docs/design/DESIGN-SYSTEM.md).
    files: ["apps/mobile/{app,src}/**/*.{ts,tsx}"],
    ignores: ["apps/mobile/src/theme/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...["Literal[value=", "TemplateElement[value.raw="].map((node) => ({
          selector: `${node}/^#([0-9a-fA-F]{3,4}){1,2}$|^(rgb|hsl)a?[(]/]`,
          message: "Use a colour token from src/theme instead.",
        })),
      ],
    },
  },
  {
    files: ["**/*.test.ts", "**/*.test.tsx", "**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
);
