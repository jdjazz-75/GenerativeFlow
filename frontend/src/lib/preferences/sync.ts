import { api } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

import { usePreferences } from "./preferencesStore";

export const SAVE_DELAY_MS = 300;

const state = () => usePreferences.getState();

export async function loadPreferences() {
  const before = state().preferences;
  try {
    const saved = await api.loadPreferences();
    if (state().preferences === before) usePreferences.setState({ preferences: saved });
  } catch {
    // The banner already says that the engine is stopped. They are read again when it comes back.
  }
}

/** Send every change to the engine, until the returned function is called. */
export function keepPreferencesSaved(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = async () => {
    clearTimeout(timer);
    const { preferences } = state();
    try {
      await api.savePreferences(preferences);
      if (state().preferences === preferences) usePreferences.setState({ unsaved: false });
    } catch {
      // Still marked as unsaved: sent when the engine comes back.
    }
  };
  const synchronize = () => void (state().unsaved ? save() : loadPreferences());

  // Another tab may have changed them. When this one is hidden, it may be about to close.
  const onVisibilityChange = () => {
    if (document.visibilityState === "visible" || state().unsaved) synchronize();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  const stopFollowing = [
    usePreferences.subscribe(({ preferences, unsaved }, previous) => {
      if (!unsaved || preferences === previous.preferences) return;
      clearTimeout(timer);
      timer = setTimeout(() => void save(), SAVE_DELAY_MS); // dragging an edge changes them continuously
    }),
    useEngine.subscribe(({ status }, previous) => {
      if (status === "ready" && previous.status === "lost") synchronize();
    }),
  ];
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    for (const stop of stopFollowing) stop();
  };
}
