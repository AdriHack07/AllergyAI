import { AuthError as SupabaseAuthError } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { createMockAuth } from "./mock";
import { secureSessionStorage } from "./storage";
import { createSupabaseAuth, mapAuthError } from "./supabase";
import { isCode, isEmail } from "./types";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn((k: string) => Promise.resolve(store.get(k) ?? null)),
    setItemAsync: jest.fn((k: string, v: string) => {
      store.set(k, v);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((k: string) => {
      store.delete(k);
      return Promise.resolve();
    }),
  };
});

describe("auth helpers", () => {
  it("validates email and six-digit codes", () => {
    expect(isEmail(" a@b.org ")).toBe(true);
    expect(isEmail("a@b")).toBe(false);
    expect(isCode("123456")).toBe(true);
    expect(isCode("12345")).toBe(false);
  });

  it("maps Supabase errors to app errors", () => {
    expect(mapAuthError(new SupabaseAuthError("x", 429))).toBe("rate_limited");
    expect(mapAuthError(new SupabaseAuthError("x", 403, "otp_expired"))).toBe(
      "invalid_code",
    );
    expect(mapAuthError(new SupabaseAuthError("x", 500))).toBe("unknown");
  });

  it("without a configured server, sign-in reports not_configured", async () => {
    const auth = createSupabaseAuth(null);
    expect(await auth.getSession()).toBeNull();
    expect(await auth.sendCode("a@b.org")).toEqual({
      ok: false,
      error: "not_configured",
    });
  });

  it("the demo mock signs in with any six-digit code and signs out", async () => {
    const auth = createMockAuth({ signedIn: false });
    const seen: (string | null)[] = [];
    auth.onChange((s) => seen.push(s?.email ?? null));
    expect((await auth.verifyCode("a@b.org", "12")).ok).toBe(false);
    expect((await auth.verifyCode("a@b.org", "123456")).ok).toBe(true);
    await auth.signOut();
    expect(seen).toEqual(["a@b.org", null]);
  });

  it("secure storage round-trips values longer than one SecureStore chunk", async () => {
    const big = "x".repeat(5000);
    await secureSessionStorage.setItem("sb-test-auth-token", big);
    expect(await secureSessionStorage.getItem("sb-test-auth-token")).toBe(big);
    expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(4); // 3 chunks + count
    await secureSessionStorage.removeItem("sb-test-auth-token");
    expect(await secureSessionStorage.getItem("sb-test-auth-token")).toBeNull();
  });
});
