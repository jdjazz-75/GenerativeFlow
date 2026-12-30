import { create } from "zustand";

import type { ApiError, OpenProject, ProjectContent } from "@/lib/api/client";

interface ProjectState {
  /** The open project, with the changes made here. Undefined until the engine has answered. */
  opened: OpenProject | null | undefined;
  /** Changed here, and not on the disk yet. */
  unsaved: boolean;
  /** Why the last attempt to save failed. Another one follows. */
  saveError: ApiError | null;
  change: (changes: Partial<ProjectContent>) => void;
}

export const useProject = create<ProjectState>()((set) => ({
  opened: undefined,
  unsaved: false,
  saveError: null,
  change: (changes) =>
    set(({ opened }) =>
      opened ? { opened: { ...opened, content: { ...opened.content, ...changes } }, unsaved: true } : {},
    ),
}));
