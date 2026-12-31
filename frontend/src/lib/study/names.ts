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

/** The other case that already has this name on the screen, in the current language. */
export const findCaseNamed = (t: TFunction, study: Study, name: string, ownId: string | null) =>
  study.load_cases.find((one) => one.id !== ownId && isSameName(caseName(t, one), name));

/** The usual name that comes with this number is free: another case may have been called “Case 3”. */
export function freeCaseNumber(t: TFunction, study: Study): number {
  let number = nextNumber(study.load_cases);
  while (findCaseNamed(t, study, caseName(t, { number }), null)) number++;
  return number;
}

/** The name of anything that has an identifier in the study. */
export function nameOf(t: TFunction, study: Study, id: string): string {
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
