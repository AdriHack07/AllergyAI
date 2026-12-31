import appJson from "../../app.json";
import easJson from "../../eas.json";
import de from "../../locales/de.json";
import en from "../../locales/en.json";
import { WIDGET_NAME } from "../widgets/types";

/** What an App Store build must and must not contain (docs/APP-STORE.md, DECISIONS D13). */
describe("store build configuration", () => {
  const plugins = appJson.expo.plugins.map((p) =>
    typeof p === "string" ? ([p, {}] as const) : ([p[0], p[1]] as const),
  );

  it("never ships the demo backend or mock weather", () => {
    for (const profile of Object.values(easJson.build)) {
      expect(profile.env).toMatchObject({ EXPO_PUBLIC_BACKEND: "local" });
      expect(JSON.stringify(profile.env)).not.toContain("mock");
    }
  });

  it("gets the weather from our server, which holds the Open-Meteo key (D60)", () => {
    for (const profile of Object.values(easJson.build)) {
      expect(profile.env.EXPO_PUBLIC_WEATHER_URL).toMatch(
        /^https:\/\/[a-z]+\.supabase\.co\/functions\/v1\/weather\?forceFunctionRegion=eu-central-1$/,
      );
      expect(JSON.stringify(profile.env)).not.toMatch(/api_?key/i);
    }
  });

  it("asks for location only while the app is open, in both languages", () => {
    const location = plugins.find(([name]) => name === "expo-location")?.[1];
    expect(location).toMatchObject({
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      motionUsagePermission: false,
      locationWhenInUsePermission: en.ios.NSLocationWhenInUseUsageDescription,
    });
    expect(de.ios.NSLocationWhenInUseUsageDescription).toContain("1 km");
  });

  it("only plans reminders on the phone, without the push entitlement", () => {
    const notifications = plugins.find(([n]) => n === "expo-notifications");
    expect(notifications?.[1]).toEqual({ enableRemoteNotifications: false });
  });

  it("keeps health entries out of Android cloud backup", () => {
    expect(appJson.expo.android.allowBackup).toBe(false);
  });

  it("ships the widget under the name the app writes to", () => {
    const widgets = plugins.find(([name]) => name === "expo-widgets")?.[1];
    expect(widgets).toMatchObject({ widgets: [{ name: WIDGET_NAME }] });
  });
});
