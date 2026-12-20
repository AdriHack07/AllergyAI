// AAI-039: static Astro landing page, EN + DE, no client JS by default.
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  site: "https://allergyai.example",
  trailingSlash: "always",
  build: { format: "directory" },
  i18n: {
    locales: ["en", "de"],
    defaultLocale: "en",
    routing: { prefixDefaultLocale: true, redirectToDefaultLocale: false },
  },
});
