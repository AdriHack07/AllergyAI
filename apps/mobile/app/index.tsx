// The start route shows the welcome screen directly. A <Redirect> here does not fire when the
// auth guard (app/_layout.tsx) sends a signed-out user back to "/", so the screen is reused.
export { default } from "./onboarding";
