/**
 * Font files bundled with the app (no runtime network request). iOS only needs
 * Fraunces; its text and rounded fonts are the system's.
 */
import { Fraunces_600SemiBold } from "@expo-google-fonts/fraunces/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Nunito_700Bold } from "@expo-google-fonts/nunito/700Bold";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito/800ExtraBold";
import { FontDisplay, type FontSource } from "expo-font";
import { Platform } from "react-native";

const files: Record<string, number> = {
  Fraunces_600SemiBold,
  ...(Platform.OS !== "ios" && {
    Inter_400Regular,
    Inter_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  }),
};

export const fontMap: Record<string, FontSource> =
  Platform.OS === "web"
    ? Object.fromEntries(
        Object.entries(files).map(([name, uri]) => [
          name,
          { uri, display: FontDisplay.SWAP },
        ]),
      )
    : files;
