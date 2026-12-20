import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Session storage for supabase-js. Native: expo-secure-store (Keychain/Keystore), split into
 * chunks because SecureStore values are limited to ~2 KB. Web: localStorage (the default).
 */
const CHUNK = 1800;
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_");

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const k = safeKey(key);
    const count = await SecureStore.getItemAsync(`${k}.n`);
    if (count === null) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(count); i++) {
      const part = await SecureStore.getItemAsync(`${k}.${String(i)}`);
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join("");
  },
  async setItem(key: string, value: string): Promise<void> {
    const k = safeKey(key);
    await this.removeItem(key);
    const count = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < count; i++) {
      await SecureStore.setItemAsync(
        `${k}.${String(i)}`,
        value.slice(i * CHUNK, (i + 1) * CHUNK),
      );
    }
    await SecureStore.setItemAsync(`${k}.n`, String(count));
  },
  async removeItem(key: string): Promise<void> {
    const k = safeKey(key);
    const count = await SecureStore.getItemAsync(`${k}.n`);
    for (let i = 0; i < Number(count ?? 0); i++) {
      await SecureStore.deleteItemAsync(`${k}.${String(i)}`);
    }
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};

/** undefined on web lets supabase-js use localStorage. */
export const sessionStorage =
  Platform.OS === "web" ? undefined : secureSessionStorage;
