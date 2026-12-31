import type { BoxObstacle, Check, CylinderObstacle, Load, LoadCase, Part, PreservedRegion, Study, Support } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { activeStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";
import { usePick } from "@/viewer/pickStore";

import { examplePart } from "./parts";
import { emptyStudy, projectWith } from "./projects";

/** On the hole made of faces 4 and 5 of the example part. */
export const support: Support = { id: "wall", number: 1, faces: [4, 5], kind: "fixed", preserved_thickness_mm: 3 };

/** 10 kg on the plane of the example part. */
export const load: Load = {
  id: "weight",
  number: 1,
  faces: [0],
  force_n: 98.1,
  direction: { kind: "face", vector: null, is_reversed: false },
  preserved_thickness_mm: 3,
};

export const withLoads = (...loads: Load[]): Pick<Study, "load_cases"> => ({
  load_cases: emptyStudy.load_cases.map((one) => ({ ...one, loads })),
});

/** Held and loaded: nothing is missing. */
export const simpleStudy: Study = { ...emptyStudy, supports: [support], ...withLoads(load) };

/** On the hole of the support, and on another one. */
export const region: PreservedRegion = { id: "zone", number: 1, faces: [4, 5, 6], thickness_mm: 5 };

/** In front of the hole made of faces 4 and 5. */
export const cylinder: CylinderObstacle = {
  id: "screw",
  number: 1,
  shape: "cylinder",
  hole_faces: [4, 5],
  is_other_side: false,
  offset_mm: 0,
  diameter_mm: 12,
  length_mm: 30,
};

export const box: BoxObstacle = { id: "tool", number: 1, shape: "box", center_mm: [50, 0, 5], size_mm: [20, 10, 10] };

/** A push of 50 N along X, on a hole. */
export const push: Load = {
  ...load,
  id: "push",
  number: 2,
  faces: [6],
  force_n: 50,
  direction: { kind: "x", vector: null, is_reversed: false },
};

export const shock: LoadCase = { id: "shock", number: 2, name: "Choc latéral", weight: 2, loads: [push] };

/** The simple study, and another situation. */
export const twoCases: Study = { ...simpleStudy, load_cases: [...simpleStudy.load_cases, shock] };

export const check = (code: Check["code"], changes: Partial<Check> = {}): Check => ({
  code,
  is_blocking: true,
  elements: [],
  params: {},
  movements: [],
  ...changes,
});

/** Open a project that holds this study, on the example part, with nothing chosen and no open tool. */
export function openStudy(study: Partial<Study> = {}, part: Part = examplePart) {
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" }, true);
  usePick.setState(usePick.getInitialState(), true);
  useProject.setState({ ...useProject.getInitialState(), opened: { ...projectWith(study), part_id: part.id } }, true);
  useStudyStore.setState(useStudyStore.getInitialState(), true);
}

export function currentStudy(): Study {
  const { opened } = useProject.getState();
  if (!opened) throw new Error("no project");
  return activeStudy(opened.content);
}

/** Choose faces of the example part, as in the 3D view. */
export const choose = (...faces: number[]) => usePick.getState().select(examplePart.id, faces);

export const chosen = () => usePick.getState().selected;
