// Dynamic Expo config: app.json plus build-time overrides.
// PREVIEW_BASE_URL (e.g. /AllergyAI) sets experiments.baseUrl for the GitHub Pages
// demo preview only (DECISIONS D14). Local and store builds leave it unset.
module.exports = ({ config }) => {
  const baseUrl = process.env.PREVIEW_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
