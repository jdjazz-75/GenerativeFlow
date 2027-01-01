/** How to say what the engine found, and where to correct it. The rules themselves are only in the engine. */
import type { TFunction } from "i18next";

import type { Language } from "@/i18n";
import type { Check, CheckCode, Movement, Study, StudyReport } from "@/lib/api/client";
import { formatNumber } from "@/lib/format";

import type { Vector } from "./direction";
import { describeMass } from "./mass";
import { findElement, isInStudy } from "./model";
import { nameOf } from "./names";

export const LINES = ["supports", "loads", "target_mass", "zones"] as const;

export type Line = (typeof LINES)[number];

const LINE_OF: Record<CheckCode, Line | "of_element"> = {
  no_support: "supports",
  part_free: "supports",
  load_case_empty: "loads",
  load_without_direction: "loads",
  load_on_support: "loads",
  single_load_case: "loads",
  preserved_too_heavy: "target_mass",
  obstacles_too_large: "target_mass",
  obstacle_on_preserved: "zones",
  preserved_thin: "zones",
  face_missing: "of_element",
};

export function lineOf({ code, elements: [first = ""] }: Check, study: Study): Line {
  const line = LINE_OF[code];
  if (line !== "of_element") return line;
  const kind = findElement(study, first)?.kind;
  return kind === "support" ? "supports" : kind === "load" ? "loads" : "zones";
}

/** Where to correct it: a new element, an existing one, or a value of the study. */
export type Destination =
  | { open: "support" | "load_case" }
  /** A new load in this case. */
  | { load: string }
  | { edit: string }
  | { show: "target_mass" };

/** Null when nothing in the application can correct it yet. */
export function destinationOf({ code, elements: [first = ""] }: Check, study: Study): Destination | null {
  switch (code) {
    case "no_support":
      return { open: "support" };
    case "load_case_empty":
      return { load: first };
    case "single_load_case":
      return { open: "load_case" };
    case "preserved_too_heavy":
    case "obstacles_too_large":
      return { show: "target_mass" };
    default:
      return findElement(study, first) ? { edit: first } : null;
  }
}

/** They are about several elements, without naming them: they still hold for those that are left. */
const ABOUT_SEVERAL: ReadonlySet<CheckCode> = new Set(["part_free", "obstacles_too_large"]);

/**
 * What an earlier report can still say of the study, while the next one is awaited. An element that was
 * deleted since has no name any more, and nothing to correct.
 */
export function withoutLost(report: StudyReport, study: Study): StudyReport {
  const isLost = (id: string) => !isInStudy(study, id);
  if (!report.checks.some(({ elements }) => elements.some(isLost))) return report;
  const checks = report.checks.flatMap((check) => {
    if (!check.elements.some(isLost)) return [check];
    const elements = check.elements.filter((id) => !isLost(id));
    return ABOUT_SEVERAL.has(check.code) && elements.length > 0 ? [{ ...check, elements }] : [];
  });
  return { ...report, checks };
}

export function describeCheck(t: TFunction, check: Check, study: Study, language: Language): string {
  const { code, elements, params } = check;
  const mass = (name: string) => describeMass(t, params[name] ?? 0, study.material, language);
  const target = mass("target_mm3");
  const [name = "", other = ""] = elements.map((id) => nameOf(t, study, id));
  switch (code) {
    case "part_free":
      return t("study.checks.codes.part_free", { movements: describeMovements(t, check.movements, language) });
    case "preserved_too_heavy":
      return t("study.checks.codes.preserved_too_heavy", { preserved: mass("preserved_mm3"), target });
    case "obstacles_too_large":
      return t("study.checks.codes.obstacles_too_large", { available: mass("available_mm3"), target });
    case "preserved_thin":
      return t("study.checks.codes.preserved_thin", {
        name,
        thickness: formatNumber(params.thickness_mm ?? 0, language, 2),
      });
    default:
      return t(`study.checks.codes.${code}`, { name, other });
  }
}

/** Every way a rigid body can move: three slides and three turns. */
const ALL_MOVEMENTS = 6;

function describeMovements(t: TFunction, movements: readonly Movement[], language: Language) {
  if (movements.length >= ALL_MOVEMENTS) return t("study.movements.any");
  const list = new Intl.ListFormat(language, { type: "conjunction" });
  const parts = (["slide", "turn"] as const).flatMap((kind) => {
    const axes = movements.filter((movement) => movement.kind === kind).map(({ axis }) => describeAxis(t, axis, language));
    return axes.length > 0 ? [t(`study.movements.${kind}`, { axes: list.format(axes) })] : [];
  });
  return t("study.movements.some", { movements: list.format(parts) });
}

const NAMES = ["X", "Y", "Z"] as const;

/** `X`, or the vector when it follows no axis. With its way, `+X` or `−X`. */
export function describeAxis(t: TFunction, axis: Vector, language: Language, withWay = false) {
  const along = axis.findIndex((value) => Math.abs(value) > 1 - 1e-6);
  const name = NAMES[along];
  if (name) return withWay ? `${(axis[along] ?? 0) > 0 ? "+" : "−"}${name}` : name;
  const [x, y, z] = axis.map((value) => formatNumber(value + 0, language, 2));
  return t("study.movements.vector", { x, y, z });
}
