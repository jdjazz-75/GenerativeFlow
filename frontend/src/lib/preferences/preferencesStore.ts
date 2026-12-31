import { create } from "zustand";

import type { PanelLayout, Preferences } from "@/lib/api/client";

/** Limits of the engine, which refuses other values. */
export const PANEL_WIDTH = { min: 200, max: 480 };

/** Used until the engine answers. */
export const DEFAULT_PREFERENCES: Preferences = {
  language: "fr",
  theme: "light",
  left_panel: { width: 260, collapsed: false },
  right_panel: { width: 300, collapsed: false },
  force_unit: "kg",
};

interface PreferencesState {
  preferences: Preferences;
  /** Changed here, and not known by the engine yet. */
  unsaved: boolean;
  change: (changes: Partial<Preferences>) => void;
}

export const usePreferences = create<PreferencesState>()((set) => ({
  preferences: DEFAULT_PREFERENCES,
  unsaved: false,
  change: (changes) => set((state) => ({ preferences: { ...state.preferences, ...changes }, unsaved: true })),
}));

/** For a tool whose settings are in this panel. */
export function expandPanel(side: "left" | "right") {
  const panel = `${side}_panel` as const;
  const { preferences, change } = usePreferences.getState();
  if (preferences[panel].collapsed) change({ [panel]: { ...preferences[panel], collapsed: false } });
}

export function usePanelLayout(side: "left" | "right") {
  const panel = `${side}_panel` as const;
  const layout = usePreferences((state) => state.preferences[panel]);
  const change = (changes: Partial<PanelLayout>) =>
    usePreferences.getState().change({ [panel]: { ...layout, ...changes } });
  return [layout, change] as const;
}
