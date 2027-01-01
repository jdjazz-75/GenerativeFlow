import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { api, ApiError, type Preferences } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { useEngine } from "@/lib/engine/engineStore";

import { DEFAULT_PREFERENCES, PANEL_WIDTH, usePreferences } from "./preferencesStore";
import { keepPreferencesSaved, loadPreferences, SAVE_DELAY_MS } from "./sync";

const english: Preferences = { ...DEFAULT_PREFERENCES, language: "en" };
const current = () => usePreferences.getState().preferences;
const change = (changes: Partial<Preferences>) => usePreferences.getState().change(changes);
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

let stop: () => void;
let load: MockInstance<typeof api.loadPreferences>;
let save: MockInstance<typeof api.savePreferences>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.restoreAllMocks();
  load = vi.spyOn(api, "loadPreferences").mockResolvedValue(english);
  save = vi.spyOn(api, "savePreferences").mockImplementation((preferences) => Promise.resolve(preferences));
  usePreferences.setState(usePreferences.getInitialState());
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready" });
  stop = keepPreferencesSaved();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

const show = (visibility: "visible" | "hidden") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(visibility);
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("preferences", () => {
  it("come from the engine, and are not sent back", async () => {
    await loadPreferences();
    expect(current()).toEqual(english);
    await wait(10 * SAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
  });

  it("keep the usual values when the engine does not answer", async () => {
    load.mockRejectedValue(new ApiError("engine_unreachable"));
    await loadPreferences();
    expect(current()).toEqual(DEFAULT_PREFERENCES);
  });

  it("are saved once after a series of changes", async () => {
    for (const width of [270, 280, 290]) {
      change({ left_panel: { width, collapsed: false } });
      await wait(SAVE_DELAY_MS / 2);
    }
    await wait(SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledExactlyOnceWith({
      ...DEFAULT_PREFERENCES,
      left_panel: { width: 290, collapsed: false },
    });
  });

  it("are sent when the engine comes back, if they changed while it was stopped", async () => {
    useEngine.getState().lose();
    save.mockRejectedValue(new ApiError("engine_unreachable"));
    change({ theme: "dark" });
    await wait(10 * SAVE_DELAY_MS);
    save.mockClear().mockImplementation((preferences) => Promise.resolve(preferences));

    useEngine.getState().receive({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
    await wait(0);
    expect(save).toHaveBeenCalledExactlyOnceWith({ ...DEFAULT_PREFERENCES, theme: "dark" });
    expect(load).not.toHaveBeenCalled();
    expect(current().theme).toBe("dark");
  });

  it("are read again when the engine comes back, if nothing changed here", async () => {
    useEngine.getState().lose();
    useEngine.getState().receive({ instance_id: "b", model_revision: 0, project_revision: 0, analysis_revision: 0, job: null });
    await wait(0);
    expect(current()).toEqual(english);
    expect(save).not.toHaveBeenCalled();
  });

  it("are saved at once when the page is left", async () => {
    change({ theme: "dark" });
    show("hidden");
    expect(save).toHaveBeenCalledOnce();
    await wait(10 * SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledOnce();
  });

  it("follow the changes made in another tab", async () => {
    show("hidden");
    expect(load).not.toHaveBeenCalled();
    show("visible");
    await wait(0);
    expect(current()).toEqual(english);
  });

  it("do not lose a change made while they are read", async () => {
    const reading = loadPreferences();
    change({ theme: "dark" });
    await reading;
    expect(current()).toEqual({ ...DEFAULT_PREFERENCES, theme: "dark" });
  });

  it("use the same panel limits as the engine", () => {
    const { minimum, maximum } = openapi.components.schemas.PanelLayout.properties.width;
    expect(PANEL_WIDTH).toEqual({ min: minimum, max: maximum });
  });
});
