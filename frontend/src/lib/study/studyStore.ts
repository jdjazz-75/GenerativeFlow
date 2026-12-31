import { create } from "zustand";

import type { Part } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";
import { useProject } from "@/lib/project/projectStore";
import { usePick } from "@/viewer/pickStore";

import { changeStudy, withoutElement } from "./edit";
import { inputOf, type LoadInput, newInput, type SupportInput, type ToolInput, withInput } from "./input";
import { activeStudy, findElement, newId } from "./model";

/** An open tool. Its faces are the selection: the same gestures choose both. */
export type OpenTool = ToolInput & {
  /** Another number for each opening. */
  opening: number;
  partId: string;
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
  /** The field to go to. */
  wanted: Setting | null;
  openTool: (part: Part, kind: ToolInput["kind"]) => void;
  /** Open the tool of an element, with its values. */
  edit: (part: Part, id: string) => void;
  change: (changes: Partial<SupportInput> | Partial<LoadInput>) => void;
  /** Put what is written in the study: one single change. `problemOf` must have found nothing to say. */
  confirm: () => void;
  cancel: () => void;
  select: (part: Part, id: string) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  want: (setting: Setting | null) => void;
}

const NOTHING = { tool: null, hidden: new Set<string>(), selectedId: null, wanted: null };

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
    const before = tool?.partId === part.id ? tool.before : selectedIn(part);
    set({ tool: { ...input, opening: ++openings, partId: part.id, before }, selectedId: null });
  };
  /** The faces that the part really has: a project may have been changed by hand. */
  const facesOf = (part: Part, id: string) => {
    const study = currentStudy();
    const found = study && findElement(study, id);
    return found && { found, faces: found.element.faces.filter((face) => face < part.faces.length) };
  };
  return {
    ...NOTHING,
    openTool: (part, kind) => open(part, newInput(kind)),
    edit: (part, id) => {
      const target = facesOf(part, id);
      if (!target) return;
      open(part, inputOf(target.found));
      usePick.getState().select(part.id, target.faces);
    },
    change: (changes) => set(({ tool }) => ({ tool: tool && ({ ...tool, ...changes } as OpenTool) })),
    confirm: () => {
      const { tool } = get();
      if (!tool) return;
      const { contentId, selected, clear } = usePick.getState();
      set({ tool: null });
      if (contentId === tool.partId) changeStudy((study) => withInput(study, tool, selected, newId()));
      clear(); // the next tool must not start with the same faces
    },
    cancel: () => {
      const { tool } = get();
      if (!tool) return;
      set({ tool: null });
      const { contentId, select } = usePick.getState();
      if (contentId === tool.partId) select(tool.partId, tool.before);
    },
    select: (part, id) => {
      const target = facesOf(part, id);
      if (!target || get().tool) return; // the selection belongs to the tool
      usePick.getState().select(part.id, target.faces);
      set({ selectedId: id });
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

/** What is written in a tool only makes sense for the study, the part and the element it was opened on. */
useProject.subscribe(({ opened }, { opened: before }) => {
  if (opened === before) return;
  if (opened?.id !== before?.id) {
    useStudyStore.setState(NOTHING);
    return;
  }
  const { tool, cancel } = useStudyStore.getState();
  if (!tool || !opened) return;
  if (opened.part_id !== tool.partId) useStudyStore.setState({ tool: null });
  else if (opened.content.active_study_id !== before?.content.active_study_id) cancel();
  else if (tool.id !== null && !findElement(activeStudy(opened.content), tool.id)) cancel();
});

/** The selection is no longer the one of the element that was chosen. */
usePick.subscribe(({ selected }, { selected: before }) => {
  if (selected !== before) useStudyStore.setState({ selectedId: null });
});
