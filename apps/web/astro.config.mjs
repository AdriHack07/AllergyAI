// AAI-039: static Astro landing page, EN + DE, no client JS by default.
// LANDING_BASE sets the URL prefix; only the GitHub Pages workflow sets it (/AllergyAI/landing, DECISIONS D20).
// The app name and the domain live in src/site.json.
import { defineConfig } from "astro/config";
import site from "./src/site.json" with { type: "json" };

export default defineConfig({
  output: "static",
  site: site.url,
  base: process.env.LANDING_BASE ?? "/",
  trailingSlash: "always",
  build: { format: "directory", inlineStylesheets: "always" },
  i18n: {
    locales: ["en", "de"],
    defaultLocale: "en",
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
});
