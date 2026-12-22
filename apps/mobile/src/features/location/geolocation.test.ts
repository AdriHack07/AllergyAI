import * as Location from "expo-location";
import { nativeGeolocation } from "./geolocation";

jest.mock("expo-location", () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));
const permission = Location.requestForegroundPermissionsAsync as jest.Mock;
const position = Location.getCurrentPositionAsync as jest.Mock;

const ask = () =>
  new Promise((resolve) => {
    nativeGeolocation.getCurrentPosition(
      (p) => {
        resolve(p.coords);
      },
      (e) => {
        resolve(e.code);
      },
      { timeout: 20 },
    );
  });

describe("native geolocation", () => {
  it("returns the position at ~1 km accuracy", async () => {
    permission.mockResolvedValue({ granted: true });
    const coords = { latitude: 48.2, longitude: 16.4 };
    position.mockResolvedValue({ coords });
    expect(await ask()).toEqual(coords);
    expect(position).toHaveBeenCalledWith({ accuracy: 2 });
  });

  it("reports a denial without asking for a position", async () => {
    position.mockClear();
    permission.mockResolvedValue({ granted: false });
    expect(await ask()).toBe(1);
    expect(position).not.toHaveBeenCalled();
  });

  it("reports failures and timeouts", async () => {
    permission.mockResolvedValue({ granted: true });
    position.mockRejectedValue(new Error("off"));
    expect(await ask()).toBe(2);
    position.mockReturnValue(new Promise(() => undefined));
    expect(await ask()).toBe(3);
  });
});
