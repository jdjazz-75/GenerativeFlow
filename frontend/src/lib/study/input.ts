/** What is being written in an open tool, until it becomes an element of the study. */
import type { Language } from "@/i18n";
import type { DirectionKind, Load, LoadDirection, Part, Study, Support } from "@/lib/api/client";
import { formatForInput, parseNumber } from "@/lib/format";
import type { Faces } from "@/lib/model/selection";

import { forceDirection, surfacesOf } from "./direction";
import { withLoad, withoutElement, withSupport } from "./edit";
import type { ForceInput } from "./force";
import { allLoads, firstCase, nextNumber, type StudyElement } from "./model";

/** Limits of the engine, which refuses other values. */
export const MAX_THICKNESS_MM = 1000;
export const MAX_FORCE_N = 1_000_000;
const USUAL_THICKNESS_MM = 3;

/** The text is only there once something was typed: it then follows neither the language nor the study. */
export interface NumberInput {
  typed: string | null;
  value: number | null;
}

export const given = (value: number): NumberInput => ({ typed: null, value });

export const typed = (text: string): NumberInput => ({ typed: text, value: parseNumber(text) });

export const textOf = ({ typed: text, value }: NumberInput, language: Language) =>
  text ?? (value === null ? "" : formatForInput(value, language));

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
  components: [NumberInput, NumberInput, NumberInput];
  isReversed: boolean;
}

export type ToolInput = SupportInput | LoadInput;

const ZERO: LoadInput["components"] = [given(0), given(0), given(0)];

export function newInput(kind: ToolInput["kind"]): ToolInput {
  const common = { id: null, thickness: given(USUAL_THICKNESS_MM) };
  if (kind === "support") return { ...common, kind, type: "fixed" };
  const force = { typed: null, unit: null, value: null };
  return { ...common, kind, force, direction: "face", components: ZERO, isReversed: false };
}

export function inputOf({ kind, element }: StudyElement): ToolInput {
  const common = { id: element.id, thickness: given(element.preserved_thickness_mm) };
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
  | { code: "already_fixed"; other: Support }
  | {
      code:
        | "no_face"
        | "no_force"
        | "force_sign"
        | "force_large"
        | "no_direction"
        | "vector"
        | "vector_null"
        | "thickness";
    };

export function facesProblem({ kind, id }: ToolInput, faces: Faces, study: Study): Problem | null {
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

/** The first reason to refuse the input, from the top of the tool to the bottom. */
export function problemOf(input: ToolInput, faces: Faces, part: Part, study: Study): Problem | null {
  const about = facesProblem(input, faces, study);
  if (about) return about;
  if (input.kind === "load") {
    const problem = forceProblem(input.force) ?? vectorProblem(input);
    if (problem) return problem;
    if (!forceDirection(directionOf(input), surfacesOf(part, faces))) return { code: "no_direction" };
  }
  return thicknessProblem(input.thickness);
}

/**
 * The study with the element that is being written, to draw it or to keep it. A number that cannot be
 * read yet is replaced by a harmless one, which `problemOf` never lets into the project.
 */
export function withInput(study: Study, input: ToolInput, faces: Faces, newElementId: string): Study {
  if (faces.length === 0) return input.id === null ? study : withoutElement(study, input.id);
  const id = input.id ?? newElementId;
  const common = {
    id,
    faces: [...faces].sort((a, b) => a - b), // chosen in another order, they are the same faces
    preserved_thickness_mm: input.thickness.value ?? USUAL_THICKNESS_MM,
  };
  const numberIn = (others: readonly { id: string; number: number }[]) =>
    others.find((other) => other.id === id)?.number ?? nextNumber(others);
  if (input.kind === "support") {
    return withSupport(study, { ...common, number: numberIn(study.supports), kind: input.type });
  }
  const load: Load = {
    ...common,
    number: numberIn(allLoads(study)),
    force_n: input.force.value ?? 0,
    direction: directionOf(input),
  };
  return withLoad(study, load, firstCase(study).id);
}
