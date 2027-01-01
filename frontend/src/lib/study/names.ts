import type { TFunction } from "i18next";

import type { Language } from "@/i18n";
import type { ForceUnit, LoadCase, Part, Study } from "@/lib/api/client";
import { formatNumber } from "@/lib/format";
import { isSameName } from "@/lib/format/naming";
import { type Faces, itemsOf } from "@/lib/model/selection";

import { fromNewtons } from "./force";
import { allLoads, nextNumber } from "./model";

type Named = Pick<LoadCase, "number"> & Partial<Pick<LoadCase, "name">>;

/** The name that was chosen, or the usual one, which follows the language. */
export const studyName = (t: TFunction, { name, number }: Named) => name ?? t("study.names.study", { number });
export const caseName = (t: TFunction, { name, number }: Named) => name ?? t("study.names.case", { number });

type Namer = typeof caseName;

/** The other one that already has this name on the screen, in the current language. */
function findNamed<T extends Named & { id: string }>(
  t: TFunction,
  items: readonly T[],
  nameIt: Namer,
  name: string,
  ownId: string | null,
) {
  return items.find((one) => one.id !== ownId && isSameName(nameIt(t, one), name));
}

/** The usual name that comes with this number is free: something else may have been called “Case 3”. */
function freeNumber(t: TFunction, items: readonly (Named & { id: string })[], nameIt: Namer): number {
  let number = nextNumber(items);
  while (findNamed(t, items, nameIt, nameIt(t, { number }), null)) number++;
  return number;
}

export const findCaseNamed = (t: TFunction, { load_cases }: Study, name: string, ownId: string | null) =>
  findNamed(t, load_cases, caseName, name, ownId);
export const findStudyNamed = (t: TFunction, studies: readonly Study[], name: string, ownId: string | null) =>
  findNamed(t, studies, studyName, name, ownId);

export const freeCaseNumber = (t: TFunction, { load_cases }: Study) => freeNumber(t, load_cases, caseName);
export const freeStudyNumber = (t: TFunction, studies: readonly Study[]) => freeNumber(t, studies, studyName);

/** The name of anything that has an identifier in the study, and of the study itself. */
export function nameOf(t: TFunction, study: Study, id: string): string {
  if (study.id === id) return studyName(t, study);
  const loadCase = study.load_cases.find((one) => one.id === id);
  if (loadCase) return caseName(t, loadCase);
  const kinds = { support: study.supports, load: allLoads(study), preserved: study.preserved, obstacle: study.obstacles };
  for (const kind of ["support", "load", "preserved", "obstacle"] as const) {
    const found = kinds[kind].find((one) => one.id === id);
    if (found) return t(`study.names.${kind}`, { number: found.number });
  }
  return "";
}

/** `2 holes and 1 face`. */
export function describeFaces(t: TFunction, part: Part, faces: Faces): string {
  const items = itemsOf(part, faces);
  const holeCount = items.filter((item) => "hole" in item).length;
  const holes = t("study.faces.holes", { count: holeCount });
  const others = t("study.faces.faces", { count: items.length - holeCount });
  if (holeCount === 0) return others;
  return holeCount === items.length ? holes : t("study.faces.both", { holes, faces: others });
}

/** With enough digits to recognise what was typed. */
export function describeForce(t: TFunction, force_n: number, unit: ForceUnit, language: Language) {
  const value = formatNumber(fromNewtons(force_n, unit), language, 3);
  return t(unit === "kg" ? "study.load.kilograms" : "study.load.newtons", { value });
}
