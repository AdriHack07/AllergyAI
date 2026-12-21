import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createSupabaseBackend } from "../backend/supabase";
import { Screen } from "../components/Screen";
import { DemoMarker } from "../components/DemoMarker";

describe("DemoMarker", () => {
  it("shows the demo marker on the mock backend", async () => {
    await render(
      <AppProviders locale="en" backend={createMockBackend(memoryStore())}>
        <DemoMarker />
      </AppProviders>,
    );
    expect(screen.getByText(/Demo mode/)).toBeTruthy();
  });

  it("is hidden on the real backend", async () => {
    await render(
      <AppProviders locale="de" backend={createSupabaseBackend(null)}>
        <DemoMarker />
      </AppProviders>,
    );
    expect(screen.queryByTestId("demo-banner")).toBeNull();
  });

  it("is part of every screen, after the emergency banner slot", async () => {
    await render(
      <AppProviders locale="en" backend={createMockBackend(memoryStore())}>
        <Screen title="Title" banner={<Text>Emergency</Text>} />
      </AppProviders>,
    );
    expect(
      screen
        .getAllByText(/Emergency|Demo mode|Title/)
        .map((n) => String(n.props.children)),
    ).toEqual(["Emergency", expect.stringContaining("Demo mode"), "Title"]);
  });
});
