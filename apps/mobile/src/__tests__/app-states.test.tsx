import { render, screen } from "@testing-library/react-native";
import { I18nextProvider } from "react-i18next";
import { AppState, STATE_KINDS, type StateKind } from "../components/AppState";
import { createI18n } from "../i18n";

const kinds = Object.keys(STATE_KINDS) as StateKind[];

// AAI-022: every honest state, in both languages, as a reviewed snapshot.
describe.each(["en", "de"] as const)("app states (%s)", (locale) => {
  it.each(kinds)("%s", async (kind) => {
    const { toJSON } = await render(
      <I18nextProvider i18n={createI18n(locale)}>
        <AppState kind={kind} />
      </I18nextProvider>,
    );
    expect(screen.getByRole("heading")).toBeTruthy();
    // No raw i18n keys leak into the UI.
    expect(JSON.stringify(toJSON())).not.toContain(`states.${kind}`);
    expect(toJSON()).toMatchSnapshot();
  });
});
