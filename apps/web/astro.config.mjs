// AAI-039: static Astro landing page, EN + DE, no client JS by default.
// LANDING_BASE sets the URL prefix; only the GitHub Pages workflow sets it (/AllergyAI/landing, DECISIONS D20).
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  site: "https://allergyai.example",
  base: process.env.LANDING_BASE ?? "/",
  trailingSlash: "always",
  build: { format: "directory" },
  i18n: {
    locales: ["en", "de"],
    defaultLocale: "en",
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
});
