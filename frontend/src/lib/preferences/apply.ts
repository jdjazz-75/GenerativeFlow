import i18next from "@/i18n";

import { usePreferences } from "./preferencesStore";
import { followShownTheme, shownTheme } from "./theme";

/** Give the page the chosen language and theme, now and after each change. */
export function applyPreferences() {
  apply();
  followShownTheme(apply);
}

function apply() {
  const { language } = usePreferences.getState().preferences;
  if (i18next.language !== language) void i18next.changeLanguage(language);

  const theme = shownTheme();
  if (document.documentElement.dataset.theme === theme) return;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme); // index.html reads it, to avoid a white flash before the first display
  } catch {
    // Storage refused by the browser: only the flash remains.
  }
}
