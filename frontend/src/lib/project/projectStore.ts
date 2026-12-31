import { hashKey } from "@tanstack/react-query";
import { create } from "zustand";

import type { ApiError, OpenProject, ProjectContent, Study } from "@/lib/api/client";

/** Changes of the study that can be undone. */
export const HISTORY_LENGTH = 100;

interface ProjectState {
  /** The open project, with the changes made here. Undefined until the engine has answered. */
  opened: OpenProject | null | undefined;
  /** Changed here, and not on the disk yet. */
  unsaved: boolean;
  /** Why the last attempt to save failed. Another one follows. */
  saveError: ApiError | null;
  /** The studies before the current one, the latest last. */
  past: Study[];
  /** The studies that were undone, the next one to come back last. */
  future: Study[];
  change: (changes: Partial<ProjectContent>) => void;
  undo: () => void;
  redo: () => void;
}

export const NO_HISTORY = { past: [], future: [] };

/** Compare the values: the engine and the forms do not write the fields in the same order. */
export const isSameStudy = (one: Study, other: Study) => hashKey([one]) === hashKey([other]);

const withChanges = (opened: OpenProject, changes: Partial<ProjectContent>) => ({
  opened: { ...opened, content: { ...opened.content, ...changes } },
  unsaved: true,
});

export const useProject = create<ProjectState>()((set) => ({
  opened: undefined,
  unsaved: false,
  saveError: null,
  ...NO_HISTORY,
  change: (changes) =>
    set(({ opened, past }) => {
      if (!opened) return {};
      const { study } = opened.content;
      // The note is not part of the study: its field has its own history, the one of the browser.
      const isNewStudy = changes.study !== undefined && !isSameStudy(changes.study, study);
      const history = isNewStudy ? { past: [...past, study].slice(-HISTORY_LENGTH), future: [] } : {};
      return { ...withChanges(opened, changes), ...history };
    }),
  undo: () =>
    set(({ opened, past, future }) => {
      const study = past.at(-1);
      if (!opened || !study) return {};
      return { ...withChanges(opened, { study }), past: past.slice(0, -1), future: [...future, opened.content.study] };
    }),
  redo: () =>
    set(({ opened, past, future }) => {
      const study = future.at(-1);
      if (!opened || !study) return {};
      return { ...withChanges(opened, { study }), past: [...past, opened.content.study], future: future.slice(0, -1) };
    }),
}));
