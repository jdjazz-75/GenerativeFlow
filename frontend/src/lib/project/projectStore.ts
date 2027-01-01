import { hashKey } from "@tanstack/react-query";
import { create } from "zustand";

import type { ApiError, OpenProject, ProjectContent } from "@/lib/api/client";

/** Changes of the studies that can be undone. */
export const HISTORY_LENGTH = 100;

/** What a step of the history gives back: the studies, and the one that was shown. */
type Studies = Pick<ProjectContent, "studies" | "active_study_id">;

interface ProjectState {
  /** The open project, with the changes made here. Undefined until the engine has answered. */
  opened: OpenProject | null | undefined;
  /** Changed here, and not on the disk yet. */
  unsaved: boolean;
  /** Why the last attempt to save failed. Another one follows. */
  saveError: ApiError | null;
  /** The studies before each change, the latest last. */
  past: Studies[];
  /** The studies that were undone, the next ones to come back last. */
  future: Studies[];
  change: (changes: Partial<ProjectContent>) => void;
  undo: () => void;
  redo: () => void;
}

export const NO_HISTORY = { past: [], future: [] };

/** Compare the values: the engine and the forms do not write the fields in the same order. */
export const areSameStudies = (one: Studies, other: Studies) => hashKey(one.studies) === hashKey(other.studies);

const studiesOf = ({ studies, active_study_id }: ProjectContent): Studies => ({ studies, active_study_id });

/**
 * A step of the history, on the study that it brings back or changes: otherwise, nothing would seem to
 * happen. When it only takes a study away, what is on the screen stays, if it can.
 */
function shownStep(step: Studies, now: Studies): Studies {
  const known = new Set(now.studies.map((study) => hashKey([study])));
  const shown =
    step.studies.find((study) => !known.has(hashKey([study]))) ??
    step.studies.find((study) => study.id === now.active_study_id);
  return shown ? { ...step, active_study_id: shown.id } : step;
}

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
      const before = studiesOf(opened.content);
      // The note is not part of a study: its field has its own history, the one of the browser. And
      // showing another study does not change any.
      const isStep = changes.studies !== undefined && !areSameStudies({ ...before, ...changes }, before);
      const history = isStep ? { past: [...past, before].slice(-HISTORY_LENGTH), future: [] } : {};
      return { ...withChanges(opened, changes), ...history };
    }),
  undo: () =>
    set(({ opened, past, future }) => {
      const studies = past.at(-1);
      if (!opened || !studies) return {};
      const undone = studiesOf(opened.content);
      return { ...withChanges(opened, shownStep(studies, undone)), past: past.slice(0, -1), future: [...future, undone] };
    }),
  redo: () =>
    set(({ opened, past, future }) => {
      const studies = future.at(-1);
      if (!opened || !studies) return {};
      const before = studiesOf(opened.content);
      return { ...withChanges(opened, shownStep(studies, before)), past: [...past, before], future: future.slice(0, -1) };
    }),
}));
