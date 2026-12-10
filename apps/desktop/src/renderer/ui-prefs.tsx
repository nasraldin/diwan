import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  DEFAULT_UI_PREFERENCES,
  type UiPreferences,
  type UiPreferencesPatch,
} from "../main/preferences-schema.js";
import { desktop } from "./bridge.js";

export type SettingsSectionId =
  | "appearance"
  | "language"
  | "account"
  | "security"
  | "devices"
  | "shortcuts"
  | "terminal"
  | "assistant"
  | "notch"
  | "preview"
  | "autonomy"
  | "rules"
  | "approvals"
  | "notifications"
  | "channels"
  | "agents"
  | "provider-accounts"
  | "machines"
  | "extensions"
  | "projects"
  | "privacy"
  | "activity";

interface UiPrefsContextValue {
  prefs: UiPreferences;
  setUiPrefs: (patch: UiPreferencesPatch) => Promise<void>;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsSection: SettingsSectionId;
  openSettings: (section?: SettingsSectionId) => void;
  /** Whether a Settings modal is mounted (signed in), so the app menu can offer Settings…. */
  settingsAvailable: boolean;
  setSettingsAvailable: (available: boolean) => void;
}

const UiPrefsContext = createContext<UiPrefsContextValue | null>(null);

export function applyDocumentThemeAttrs(prefs: UiPreferences): void {
  const root = document.documentElement;
  if (prefs.theme === "system") {
    delete root.dataset["theme"];
  } else {
    root.dataset["theme"] = prefs.theme;
  }
  root.dataset["accent"] = prefs.accent;
  if (prefs.colorVision === "none") {
    delete root.dataset["colorVision"];
  } else {
    root.dataset["colorVision"] = prefs.colorVision;
  }
  if (prefs.highContrast) {
    root.dataset["contrast"] = "high";
  } else {
    delete root.dataset["contrast"];
  }
  root.dataset["fontUiEn"] = prefs.fontUiEn;
  root.dataset["fontUiAr"] = prefs.fontUiAr;
  root.dataset["fontCode"] = prefs.fontCode;
  root.dataset["fontTerminal"] = prefs.fontTerminal;
}

export function UiPrefsProvider({
  initial,
  children,
}: Readonly<{
  initial?: UiPreferences | undefined;
  children: ReactNode;
}>): React.JSX.Element {
  const [prefs, setPrefs] = useState<UiPreferences>(initial ?? DEFAULT_UI_PREFERENCES);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>("appearance");
  const [settingsAvailable, setSettingsAvailable] = useState(false);

  useEffect(() => {
    applyDocumentThemeAttrs(prefs);
  }, [prefs]);

  const setUiPrefs = useCallback(async (patch: UiPreferencesPatch) => {
    const cleanPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as UiPreferencesPatch;
    setPrefs((current) => ({ ...current, ...cleanPatch }) as UiPreferences);
    try {
      const updated = await desktop.preferences.setUiPreferences(cleanPatch);
      if (updated.ui !== undefined) {
        setPrefs(updated.ui);
      }
    } catch {
      // Optimistic local state remains active for this window session even if disk write fails.
    }
  }, []);

  const openSettings = useCallback((section?: SettingsSectionId) => {
    if (section !== undefined) setSettingsSection(section);
    setSettingsOpen(true);
  }, []);

  const value = useMemo<UiPrefsContextValue>(
    () => ({
      prefs,
      setUiPrefs,
      settingsOpen,
      setSettingsOpen,
      settingsSection,
      openSettings,
      settingsAvailable,
      setSettingsAvailable,
    }),
    [prefs, setUiPrefs, settingsOpen, settingsSection, openSettings, settingsAvailable],
  );

  return <UiPrefsContext.Provider value={value}>{children}</UiPrefsContext.Provider>;
}

export function useUiPrefs(): UiPrefsContextValue {
  const context = useContext(UiPrefsContext);
  if (context === null) {
    throw new Error("useUiPrefs must be called inside UiPrefsProvider");
  }
  return context;
}

/** Returns UI preferences when inside `UiPrefsProvider`, or null (e.g. isolated unit tests). */
export function useOptionalUiPrefs(): UiPrefsContextValue | null {
  return useContext(UiPrefsContext);
}
