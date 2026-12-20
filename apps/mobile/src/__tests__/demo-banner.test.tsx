import { render, screen } from "@testing-library/react-native";
import { AppProviders } from "../AppProviders";
import { createMockBackend, memoryStore } from "../backend/mock";
import { createSupabaseBackend } from "../backend/supabase";
import { DemoBanner } from "../components/DemoBanner";

describe("DemoBanner", () => {
  it("shows the demo marker on the mock backend", async () => {
    await render(
      <AppProviders locale="en" backend={createMockBackend(memoryStore())}>
        <DemoBanner />
      </AppProviders>,
    );
    expect(screen.getByText(/Demo mode/)).toBeTruthy();
  });

  it("is hidden on the real backend", async () => {
    await render(
      <AppProviders locale="de" backend={createSupabaseBackend(null)}>
        <DemoBanner />
      </AppProviders>,
    );
    expect(screen.queryByTestId("demo-banner")).toBeNull();
  });
});
