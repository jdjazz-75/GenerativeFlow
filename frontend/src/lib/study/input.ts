/** What is being written in an open tool, until it becomes an element of the study. */
import type { TFunction } from "i18next";

import type { DirectionKind, Load, LoadCase, LoadDirection, Part, Study, Support } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";

import { forceDirection, surfacesOf } from "./direction";
import { withCase, withLoad, withObstacle, withoutElement, withPreserved, withSupport } from "./edit";
import type { ForceInput } from "./force";
import { allLoads, type FaceElement, findCase, nextNumber } from "./model";
import { caseName, findCaseNamed, findStudyNamed, studyName } from "./names";
import { given, type NumberInput, type VectorInput } from "./numberInput";
import { type ObstacleInput, obstacleOf, type ObstacleProblem, obstacleProblem } from "./obstacles";
import { thicknessOf } from "./preserved";

/** Limits of the engine, which refuses other values. */
export const MAX_THICKNESS_MM = 1000;
export const MAX_FORCE_N = 1_000_000;
export const USUAL_THICKNESS_MM = 3;
/** How much a load case counts in the search of the shape. */
export const WEIGHT = { min: 0.1, max: 10, usual: 1 };

interface CommonInput {
  /** The element that is changed. Null for a new one. */
  id: string | null;
  thickness: NumberInput;
}

export interface SupportInput extends CommonInput {
  kind: "support";
  type: Support["kind"];
}

export interface LoadInput extends CommonInput {
  kind: "load";
  force: ForceInput;
  direction: DirectionKind;
  components: VectorInput;
  isReversed: boolean;
}

export interface PreservedInput extends CommonInput {
  kind: "preserved";
}

interface NameInput {
  number: number;
  /** Null for the usual name, which follows the number and the language. */
  name: string | null;
}

/** A situation. It has no face: only its loads do. */
export interface LoadCaseInput extends NameInput {
  kind: "load_case";
  id: string | null;
  weight: NumberInput;
}

/** The name of the study that is shown. Another study is created at once, without any tool. */
export interface StudyNameInput extends NameInput {
  kind: "study";
  id: string;
}

/** A tool for faces, which are the selection. */
export type FaceInput = SupportInput | LoadInput | PreservedInput;

export type ToolInput = FaceInput | LoadCaseInput | ObstacleInput | StudyNameInput;

/** For the others, the selection is not their own: they leave it as it is. */
export const hasFaces = (input: ToolInput): input is FaceInput | ObstacleInput =>
  input.kind !== "load_case" && input.kind !== "study";

const ZERO: LoadInput["components"] = [given(0), given(0), given(0)];

export function newInput(kind: FaceInput["kind"]): FaceInput {
  const common = { id: null, thickness: given(USUAL_THICKNESS_MM) };
  if (kind === "preserved") return { ...common, kind };
  if (kind === "support") return { ...common, kind, type: "fixed" };
  const force = { typed: null, unit: null, value: null };
  return { ...common, kind, force, direction: "face", components: ZERO, isReversed: false };
}

export const newCaseInput = (number: number): LoadCaseInput => ({
  kind: "load_case",
  id: null,
  number,
  name: null,
  weight: given(WEIGHT.usual),
});

export const caseInputOf = ({ id, number, name = null, weight }: LoadCase): LoadCaseInput => ({
  kind: "load_case",
  id,
  number,
  name,
  weight: given(weight),
});

export const nameInputOf = ({ id, number, name = null }: Study): StudyNameInput => ({ kind: "study", id, number, name });

export function inputOf(item: FaceElement): FaceInput {
  const { kind, element } = item;
  const common = { id: element.id, thickness: given(thicknessOf(item)) };
  if (kind === "preserved") return { ...common, kind };
  if (kind === "support") return { ...common, kind, type: element.kind };
  const { kind: direction, vector, is_reversed: isReversed } = element.direction;
  const components: LoadInput["components"] = vector ? [given(vector[0]), given(vector[1]), given(vector[2])] : ZERO;
  return { ...common, kind, force: { ...given(element.force_n), unit: null }, direction, components, isReversed };
}

export function directionOf({ direction: kind, components, isReversed }: LoadInput): LoadDirection {
  const [x, y, z] = components;
  const vector: LoadDirection["vector"] = kind === "vector" ? [x.value ?? 0, y.value ?? 0, z.value ?? 0] : null;
  return { kind, vector, is_reversed: isReversed };
}

/** Why an input cannot become an element yet. */
export type Problem =
  | ObstacleProblem
  | { code: "already_fixed"; other: Support }
  | { code: "name_taken" | "study_name_taken"; name: string }
  | {
      code:
        | "no_face"
        | "no_force"
        | "force_sign"
        | "force_large"
        | "no_direction"
        | "vector"
        | "vector_null"
        | "thickness"
        | "no_name"
        | "no_study_name"
        | "weight";
    };

export function facesProblem({ kind, id }: FaceInput, faces: Faces, study: Study): Problem | null {
  if (faces.length === 0) return { code: "no_face" };
  const other = study.supports.find((support) => support.id !== id && faces.some((face) => support.faces.includes(face)));
  return kind === "support" && other ? { code: "already_fixed", other } : null;
}

export function forceProblem({ typed: text, value }: ForceInput): Problem | null {
  if (value === null) return { code: "no_force" };
  // A tiny force, once rounded, is no force at all.
  if (value <= 0) return { code: text === null ? "no_force" : "force_sign" };
  return value > MAX_FORCE_N ? { code: "force_large" } : null;
}

export const thicknessProblem = ({ value }: NumberInput): Problem | null =>
  value !== null && value > 0 && value <= MAX_THICKNESS_MM ? null : { code: "thickness" };

/** Only about the numbers: `directionProblem` says whether the faces suit the choice. */
export function vectorProblem({ direction, components }: LoadInput): Problem | null {
  if (direction !== "vector") return null;
  if (components.some(({ value }) => value === null)) return { code: "vector" };
  return components.every(({ value }) => value === 0) ? { code: "vector_null" } : null;
}

export function nameProblem(t: TFunction, { id, number, name }: LoadCaseInput, study: Study): Problem | null {
  if (name?.trim() === "") return { code: "no_name" };
  const other = findCaseNamed(t, study, caseName(t, { number, name }), id);
  return other ? { code: "name_taken", name: caseName(t, other) } : null;
}

export function studyNameProblem(t: TFunction, input: StudyNameInput, studies: readonly Study[]): Problem | null {
  if (input.name?.trim() === "") return { code: "no_study_name" };
  const other = findStudyNamed(t, studies, studyName(t, input), input.id);
  return other ? { code: "study_name_taken", name: studyName(t, other) } : null;
}

export const weightProblem = ({ value }: NumberInput): Problem | null =>
  value !== null && value >= WEIGHT.min && value <= WEIGHT.max ? null : { code: "weight" };

/** The first reason to refuse the input, from the top of the tool to the bottom. `studies` are those of the project. */
export function problemOf(
  t: TFunction,
  input: ToolInput,
  faces: Faces,
  part: Part,
  study: Study,
  studies: readonly Study[],
): Problem | null {
  if (input.kind === "study") return studyNameProblem(t, input, studies);
  if (input.kind === "load_case") return nameProblem(t, input, study) ?? weightProblem(input.weight);
  if (input.kind === "obstacle") return obstacleProblem(input, part, faces);
  const about = facesProblem(input, faces, study);
  if (about) return about;
  if (input.kind === "load") {
    const problem = forceProblem(input.force) ?? vectorProblem(input);
    if (problem) return problem;
    if (!forceDirection(directionOf(input), surfacesOf(part, faces))) return { code: "no_direction" };
  }
  return thicknessProblem(input.thickness);
}

interface Written {
  part: Part;
  /** The selection. */
  faces: Faces;
  newElementId: string;
  /** The load case that a new load joins. */
  caseId: string;
}

/**
 * The study with the element that is being written, to draw it or to keep it. A number that cannot be
 * read yet is replaced by a harmless one, which `problemOf` never lets into the project.
 */
export function withInput(study: Study, input: ToolInput, { part, faces, newElementId, caseId }: Written): Study {
  if (input.kind === "study") return { ...study, name: input.name?.trim() ?? null };
  if (input.kind === "load_case") {
    const { number, name, weight } = input;
    const id = input.id ?? newElementId;
    const loads = findCase(study, id)?.loads ?? [];
    return withCase(study, { id, number, name: name?.trim() ?? null, weight: weight.value ?? WEIGHT.usual, loads });
  }
  const id = input.id ?? newElementId;
  const numberIn = (others: readonly { id: string; number: number }[]) =>
    others.find((other) => other.id === id)?.number ?? nextNumber(others);
  if (input.kind === "obstacle") {
    const obstacle = obstacleOf(input, part, faces, { id, number: numberIn(study.obstacles) });
    return obstacle ? withObstacle(study, obstacle) : withoutElement(study, id);
  }
  if (faces.length === 0) return withoutElement(study, id);
  const { value: written } = input.thickness;
  const thickness = written === null || thicknessProblem(input.thickness) ? USUAL_THICKNESS_MM : written;
  const common = {
    id,
    faces: [...faces].sort((a, b) => a - b), // chosen in another order, they are the same faces
  };
  if (input.kind === "preserved") {
    return withPreserved(study, { ...common, number: numberIn(study.preserved), thickness_mm: thickness });
  }
  if (input.kind === "support") {
    const number = numberIn(study.supports);
    return withSupport(study, { ...common, number, kind: input.type, preserved_thickness_mm: thickness });
  }
  const load: Load = {
    ...common,
    preserved_thickness_mm: thickness,
    number: numberIn(allLoads(study)),
    force_n: input.force.value ?? 0,
    direction: directionOf(input),
  };
  return withLoad(study, load, caseId);
}
