import type { TFunction } from "i18next";

import type { Language } from "@/i18n";
import type { ForceUnit } from "@/lib/api/client";
import { formatNumber } from "@/lib/format";
import { fromNewtons, toNewtons } from "@/lib/study/force";
import { MAX_FORCE_N, MAX_THICKNESS_MM, type Problem, WEIGHT } from "@/lib/study/input";
import { describeForce } from "@/lib/study/names";
import { MAX_MM } from "@/lib/study/obstacles";

/** In N, a whole number of the unit: the value that is shown is accepted. */
const highestForce = (unit: ForceUnit) => toNewtons(Math.floor(fromNewtons(MAX_FORCE_N, unit)), unit);

/** Why an input is refused, and what to do about it. */
export function describeProblem(t: TFunction, problem: Problem, unit: ForceUnit, language: Language): string {
  switch (problem.code) {
    case "already_fixed":
      return t("study.problems.already_fixed", {
        name: t("study.names.support", { number: problem.other.number }),
      });
    case "force_large":
      return t("study.problems.force_large", { max: describeForce(t, highestForce(unit), unit, language) });
    case "thickness":
      return t("study.problems.thickness", { max: formatNumber(MAX_THICKNESS_MM, language) });
    case "length":
    case "place":
      return t(`study.problems.${problem.code}`, { max: formatNumber(MAX_MM, language) });
    case "name_taken":
    case "study_name_taken":
      return t(`study.problems.${problem.code}`, { name: problem.name });
    case "weight":
      return t("study.problems.weight", {
        min: formatNumber(WEIGHT.min, language, 1),
        max: formatNumber(WEIGHT.max, language),
      });
    default:
      return t(`study.problems.${problem.code}`);
  }
}
