import * as iap from "expo-iap";
import { createAppStorePremiumStore } from "./appStore";

export const createNativePremiumStore = () => createAppStorePremiumStore(iap);
