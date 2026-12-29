import { useSyncExternalStore } from "react";

import { usePreferences } from "./preferencesStore";

const windowsIsDark = () => window.matchMedia("(prefers-color-scheme: dark)");

/** The theme on screen, once « the one of Windows » is resolved. */
export function shownTheme(): "light" | "dark" {
  const { theme } = usePreferences.getState().preferences;
  if (theme !== "system") return theme;
  return windowsIsDark().matches ? "dark" : "light";
}

export function followShownTheme(onChange: () => void): () => void {
  const windows = windowsIsDark();
  const stop = usePreferences.subscribe(onChange);
  windows.addEventListener("change", onChange);
  return () => {
    stop();
    windows.removeEventListener("change", onChange);
  };
}

export const useShownTheme = () => useSyncExternalStore(followShownTheme, shownTheme);
