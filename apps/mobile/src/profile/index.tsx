import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth";
import { createProfileStore } from "./create";
import type { Profile, ProfileStore } from "./types";

export * from "./types";
export { displayValue } from "./units";

const deviceTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

interface PreferencesValue {
  profile: Profile;
  /** Applies a change at once and saves it; resolves false if saving failed. */
  update: (change: Partial<Profile>) => Promise<boolean>;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

export function PreferencesProvider({
  store,
  children,
}: {
  store?: ProfileStore;
  children: ReactNode;
}) {
  const { i18n } = useTranslation();
  const { state } = useAuth();
  const profileStore = useMemo(() => store ?? createProfileStore(), [store]);
  const [profile, setProfile] = useState<Profile>(() => ({
    locale: i18n.language === "de" ? "de" : "en",
    units: "metric",
    timezone: deviceTimezone(),
    home: null,
  }));

  const signedIn = state.status === "signedIn";
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void profileStore.load().then((r) => {
      if (!active || !r.ok || !r.value) return;
      const loaded = r.value;
      setProfile(loaded);
      if (i18n.language !== loaded.locale)
        void i18n.changeLanguage(loaded.locale);
    });
    return () => {
      active = false;
    };
  }, [profileStore, signedIn, i18n]);

  const update = useCallback(
    async (change: Partial<Profile>) => {
      const next = { ...profile, ...change };
      setProfile(next);
      if (change.locale && i18n.language !== change.locale) {
        await i18n.changeLanguage(change.locale);
      }
      const r = await profileStore.save(next);
      return r.ok;
    },
    [profile, profileStore, i18n],
  );

  const value = useMemo(() => ({ profile, update }), [profile, update]);
  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences outside PreferencesProvider");
  return value;
}

/** Display units; metric when rendered outside the provider (isolated component tests). */
export function useUnits(): Profile["units"] {
  return useContext(PreferencesContext)?.profile.units ?? "metric";
}
