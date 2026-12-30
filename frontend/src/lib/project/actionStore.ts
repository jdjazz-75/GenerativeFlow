import { create } from "zustand";

import { api, ApiError } from "@/lib/api/client";

import { readProject, saveNow } from "./sync";

/** Look for the projects in another folder. Rejects when it cannot be used: the panel that asks says why. */
export async function changeLocation(folder: string | null): Promise<void> {
  await saveNow(); // the open project is closed
  await api.moveProjects(folder);
  await readProject();
}

type Action = "close" | "show_folder";

interface ActionState {
  /** The last action that did not succeed, until the user has read it. */
  failure: { action: Action; error: ApiError } | null;
  /** Go back to the home screen, once everything is saved. */
  close: () => Promise<void>;
  /** For a project that can no longer be saved. */
  closeUnsaved: () => Promise<void>;
  /** Open the Windows explorer on a project, or on the folder that holds them all. */
  showFolder: (name: string | null) => Promise<void>;
  dismiss: () => void;
}

export const useProjectActions = create<ActionState>()((set) => {
  const attempt = async (action: Action, run: () => Promise<unknown>) => {
    set({ failure: null });
    try {
      await run();
    } catch (error) {
      set({ failure: { action, error: error instanceof ApiError ? error : new ApiError("internal_error") } });
    }
  };
  const closeUnsaved = async () => {
    await api.closeProject();
    await readProject(); // before the next event
  };
  return {
    failure: null,
    close: () =>
      attempt("close", async () => {
        await saveNow();
        await closeUnsaved();
      }),
    closeUnsaved: () => attempt("close", closeUnsaved),
    showFolder: (name) => attempt("show_folder", () => api.showProjectFolder(name)),
    dismiss: () => set({ failure: null }),
  };
});
