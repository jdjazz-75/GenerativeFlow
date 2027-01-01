import { create } from "zustand";

import { api, ApiError } from "@/lib/api/client";
import { mayInterrupt } from "@/lib/engine/interruption";

import { useProject } from "./projectStore";
import { readProject, saveNow } from "./sync";

/** Look for the projects in another folder. Rejects when it cannot be used: the panel that asks says why. */
export async function changeLocation(folder: string | null): Promise<void> {
  await saveNow(); // the open project is closed
  await api.moveProjects(folder);
  await readProject();
}

const isOpen = (name: string) => useProject.getState().opened?.name === name;

/** Rejects when Windows refuses the name: the dialog that asks says why. */
export async function renameProject(name: string, newName: string): Promise<void> {
  const wasOpen = isOpen(name);
  await api.renameProject(name, newName);
  if (wasOpen) await readProject(); // before the next event
}

/** Send a project to the recycle bin. Rejects when it is still there. */
export async function deleteProject(name: string): Promise<void> {
  const wasOpen = isOpen(name);
  // It can be taken back from there: with everything, if it can still be saved.
  if (wasOpen) await saveNow().catch(() => undefined);
  await api.deleteProject(name);
  if (wasOpen) await readProject();
}

type Action = "close" | "show_folder" | "duplicate";

interface ActionState {
  /** The last action that did not succeed, until the user has read it. */
  failure: { action: Action; error: ApiError } | null;
  /** Go back to the home screen, once everything is saved. */
  close: () => Promise<void>;
  /** For a project that can no longer be saved. */
  closeUnsaved: () => Promise<void>;
  /** Open the Windows explorer on a project, or on the folder that holds them all. */
  showFolder: (name: string | null) => Promise<void>;
  /** Copy a project. The open one stays the same. */
  duplicate: (name: string) => Promise<void>;
  isCopying: boolean;
  /** The last copy of the open project: the list that shows it is not on the screen. */
  copied: { name: string; originalId: string } | null;
  dismiss: () => void;
}

export const useProjectActions = create<ActionState>()((set, get) => {
  const attempt = async (action: Action, run: () => Promise<unknown>) => {
    set({ failure: null, copied: null });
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
        if (!(await mayInterrupt("close"))) return;
        await saveNow();
        await closeUnsaved();
      }),
    closeUnsaved: () =>
      attempt("close", async () => {
        if (await mayInterrupt("close")) await closeUnsaved();
      }),
    showFolder: (name) => attempt("show_folder", () => api.showProjectFolder(name)),
    isCopying: false,
    copied: null,
    duplicate: async (name) => {
      if (get().isCopying) return;
      set({ isCopying: true });
      await attempt("duplicate", async () => {
        if (isOpen(name)) await saveNow();
        const copy = await api.duplicateProject(name);
        const { opened } = useProject.getState();
        if (opened?.name === name) set({ copied: { name: copy.name, originalId: opened.id } });
      });
      set({ isCopying: false });
    },
    dismiss: () => set({ failure: null, copied: null }),
  };
});
