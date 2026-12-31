import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { memoryStore } from "../backend/mock";
import { setUsage } from "../usage";
import { createUsage, type UsageMode } from "../usage/store";

jest.mock("../auth/create", () => ({
  createAuth: () =>
    jest
      .requireActual<typeof import("../auth/mock")>("../auth/mock")
      .createMockAuth(),
}));
// A fresh phone: no consent yet.
jest.mock("../consent/create", () => ({
  createConsentStore: () => {
    const { createMockConsentStore } =
      jest.requireActual<typeof import("../consent/mock")>("../consent/mock");
    const { memoryStore: memory } =
      jest.requireActual<typeof import("../backend/mock")>("../backend/mock");
    return createMockConsentStore(memory());
  },
}));

function useMode(mode: UsageMode) {
  const u = createUsage({
    mode,
    url: "https://collector.test/usage",
    storage: memoryStore(),
    send: () => Promise.resolve(200),
    meta: () => ({ app_version: "1.0.0", locale: "en", platform: "ios" }),
  });
  setUsage(u);
  return u;
}

const consent = async () => {
  await renderRouter("./app", { initialUrl: "/consent" });
  await fireEvent.press(await screen.findByTestId("consent-health_data"));
  await fireEvent.press(screen.getByTestId("consent-continue"));
};

/** Home and reminder follow (AAI-180); both can be skipped. */
const skipSetup = async () => {
  await fireEvent.press(await screen.findByTestId("setup-skip"));
  await fireEvent.press(await screen.findByTestId("setup-skip"));
};

afterEach(() => {
  setUsage(null);
});

describe("usage question", () => {
  it.each([
    ["usage-yes", "yes"],
    ["usage-no", "no"],
  ])("comes after consent and takes one tap (%s)", async (button, choice) => {
    const u = useMode("on");
    await consent();
    await fireEvent.press(await screen.findByTestId(button));
    expect(u.choice()).toBe(choice);
    await skipSetup();
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
  });

  it("isn't asked again, nor in builds that send nothing", async () => {
    useMode("on").choose(false);
    await consent();
    await skipSetup();
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
    expect(screen.queryByTestId("usage-yes")).toBeNull();
  });

  it("asks nothing about usage when the feature is off", async () => {
    useMode("off");
    await consent();
    await skipSetup();
    expect(
      await screen.findByRole("header", { name: "How are you feeling?" }),
    ).toBeTruthy();
  });

  it("shows the current answer and lets it be changed", async () => {
    const u = useMode("on");
    u.choose(true);
    await renderRouter("./app", { initialUrl: "/usage" });
    expect(
      await screen.findByText("You are sharing usage counts."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId("usage-no"));
    expect(u.choice()).toBe("no");
  });
});
