import { create } from "zustand";

import i18next from "@/i18n";
import type { LoadCase, Part, Study } from "@/lib/api/client";
import { firstFreeName } from "@/lib/format/naming";
import type { Faces } from "@/lib/model/selection";
import { useProject } from "@/lib/project/projectStore";
import { usePick } from "@/viewer/pickStore";

import { changeStudy, copyOfCase, withCase, withoutElement, withPreserved } from "./edit";
import {
  caseInputOf,
  hasFaces,
  inputOf,
  type LoadCaseInput,
  type LoadInput,
  nameInputOf,
  newCaseInput,
  newInput,
  type StudyNameInput,
  type SupportInput,
  type ToolInput,
  USUAL_THICKNESS_MM,
  withInput,
} from "./input";
import { activeStudy, caseOfLoad, facesOf, findCase, findElement, newId, nextNumber, shownCase } from "./model";
import { findCaseNamed, freeCaseNumber } from "./names";
import { newObstacleInput, type ObstacleInput, obstacleInputOf } from "./obstacles";
import { facesOfHolesToKeep } from "./preserved";
import { showStudy } from "./studies";

/** An open tool. Its faces are the selection: the same gestures choose both. */
export type OpenTool = ToolInput & {
  /** Another number for each opening. */
  opening: number;
  part: Part;
  /** What was selected before, given back if the tool is given up. */
  before: Faces;
};

/** A value of the study that has its own field in the properties. */
export type Setting = "target_mass" | "material";

interface StudyState {
  tool: OpenTool | null;
  /** Elements that are not drawn. */
  hidden: ReadonlySet<string>;
  /** Chosen in the browser. */
  selectedId: string | null;
  /** The load case that is shown. `shownCase` replaces it if it is gone. */
  shownCaseId: string | null;
  /** The field to go to. */
  wanted: Setting | null;
  openTool: (part: Part, kind: Exclude<ToolInput["kind"], "study">) => void;
  /** Open the tool of an element, of a load case or of a study, with its values. */
  edit: (part: Part, id: string) => void;
  change: (
    changes:
      | Partial<SupportInput>
      | Partial<LoadInput>
      | Partial<LoadCaseInput>
      | Partial<ObstacleInput>
      | Partial<StudyNameInput>,
  ) => void;
  /** Put what is written in the study: one single change. `problemOf` must have found nothing to say. */
  confirm: () => void;
  cancel: () => void;
  select: (part: Part, id: string) => void;
  /** Show a load case. The others are only outlined. */
  show: (caseId: string) => void;
  duplicateCase: (caseId: string) => void;
  /** One region with every hole that no region holds yet. */
  preserveHoles: (part: Part) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  want: (setting: Setting | null) => void;
}

const NOTHING = { tool: null, hidden: new Set<string>(), selectedId: null, shownCaseId: null, wanted: null };

let openings = 0;

const currentStudy = () => {
  const { opened } = useProject.getState();
  return opened ? activeStudy(opened.content) : null;
};

/** What the tools and the browser of the study show. Nothing here is saved, and nothing can be undone. */
export const useStudyStore = create<StudyState>()((set, get) => {
  const selectedIn = (part: Part) => {
    const { contentId, selected } = usePick.getState();
    return contentId === part.id ? selected : [];
  };
  const open = (part: Part, input: ToolInput) => {
    const { tool } = get();
    const before = tool?.part.id === part.id ? tool.before : selectedIn(part);
    set({ tool: { ...input, opening: ++openings, part, before }, selectedId: null });
  };
  /** They have no face: the tool that was open gives back the selection of before. */
  const openNamed = (part: Part, input: LoadCaseInput | StudyNameInput) => {
    get().cancel();
    open(part, input);
  };
  /** Its arrows would be faint in a case that is not shown. */
  const showCaseOf = (loadId: string) => {
    const study = currentStudy();
    const loadCase = study && caseOfLoad(study, loadId);
    if (loadCase) set({ shownCaseId: loadCase.id });
  };
  /** The faces that the part really has: a project may have been changed by hand. */
  const targetOf = (part: Part, id: string) => {
    const study = currentStudy();
    const found = study && findElement(study, id);
    return found && { found, faces: facesOf(found).filter((face) => face < part.faces.length) };
  };
  return {
    ...NOTHING,
    openTool: (part, kind) => {
      const study = currentStudy();
      if (kind === "obstacle") open(part, newObstacleInput(part));
      else if (kind !== "load_case") open(part, newInput(kind));
      else if (study) openNamed(part, newCaseInput(freeCaseNumber(i18next.t, study)));
    },
    edit: (part, id) => {
      const named = useProject.getState().opened?.content.studies.find((one) => one.id === id);
      if (named) {
        showStudy(id); // a tool is always about the study on the screen
        openNamed(part, nameInputOf(named));
        return;
      }
      const study = currentStudy();
      const loadCase = study && findCase(study, id);
      if (loadCase) {
        openNamed(part, caseInputOf(loadCase));
        return;
      }
      const target = targetOf(part, id);
      if (!target) return;
      const { found } = target;
      open(part, found.kind === "obstacle" ? obstacleInputOf(part, found.element) : inputOf(found));
      showCaseOf(id);
      usePick.getState().select(part.id, target.faces);
    },
    change: (changes) => set(({ tool }) => ({ tool: tool && ({ ...tool, ...changes } as OpenTool) })),
    confirm: () => {
      const { tool } = get();
      if (!tool) return;
      const { part } = tool;
      const newElementId = newId();
      const faces = selectedIn(part);
      set({ tool: null });
      changeStudy((study) =>
        withInput(study, tool, { part, faces, newElementId, caseId: shownCase(study, get().shownCaseId).id }),
      );
      if (tool.kind === "load_case") set({ shownCaseId: tool.id ?? newElementId });
      if (hasFaces(tool)) usePick.getState().clear(); // the next tool must not start with the same faces
    },
    cancel: () => {
      const { tool } = get();
      if (!tool) return;
      set({ tool: null });
      if (!hasFaces(tool)) return;
      const { contentId, select } = usePick.getState();
      if (contentId === tool.part.id) select(tool.part.id, tool.before);
    },
    select: (part, id) => {
      const target = targetOf(part, id);
      if (!target || get().tool) return; // the selection belongs to the tool
      usePick.getState().select(part.id, target.faces);
      showCaseOf(id);
      set({ selectedId: id });
    },
    show: (shownCaseId) => set({ shownCaseId }),
    duplicateCase: (caseId) => {
      const { t } = i18next;
      let copy: LoadCase | undefined;
      changeStudy((study) => {
        const source = findCase(study, caseId);
        if (!source) return study;
        const isTaken = (name: string) => findCaseNamed(t, study, name, null) !== undefined;
        const name = source.name ? firstFreeName(source.name, isTaken) : null;
        copy = copyOfCase(study, source, { number: freeCaseNumber(t, study), name });
        return withCase(study, copy);
      });
      if (copy) set({ shownCaseId: copy.id });
    },
    preserveHoles: (part) => {
      const study = currentStudy();
      const faces = study ? facesOfHolesToKeep(part, study) : [];
      if (faces.length === 0) return;
      changeStudy((current) => {
        const number = nextNumber(current.preserved);
        return withPreserved(current, { id: newId(), number, faces, thickness_mm: USUAL_THICKNESS_MM });
      });
    },
    toggle: (id) =>
      set(({ hidden }) => {
        const next = new Set(hidden);
        if (!next.delete(id)) next.add(id);
        return { hidden: next };
      }),
    remove: (id) => changeStudy((study) => withoutElement(study, id)),
    want: (wanted) => {
      if (wanted) get().cancel(); // its field is behind the tool
      set({ wanted });
    },
  };
});

const isThere = (study: Study, id: string) =>
  study.id === id || findElement(study, id) !== undefined || findCase(study, id) !== undefined;

/** What is written in a tool only makes sense for the study, the part and the element it was opened on. */
useProject.subscribe(({ opened }, { opened: before }) => {
  if (opened === before) return;
  if (opened?.id !== before?.id) {
    useStudyStore.setState(NOTHING);
    return;
  }
  if (!opened) return;
  const { tool, cancel, selectedId } = useStudyStore.getState();
  const isOtherStudy = opened.content.active_study_id !== before?.content.active_study_id;
  if (isOtherStudy && selectedId !== null) usePick.getState().clear(); // its element is no longer on the screen
  if (!tool) return;
  if (opened.part_id !== tool.part.id) useStudyStore.setState({ tool: null });
  else if (isOtherStudy) cancel();
  else if (tool.id !== null && !isThere(activeStudy(opened.content), tool.id)) cancel();
});

/** The selection is no longer the one of the element that was chosen. */
usePick.subscribe(({ selected }, { selected: before }) => {
  if (selected !== before) useStudyStore.setState({ selectedId: null });
});
