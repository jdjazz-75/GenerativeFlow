import { afterEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";
import type { Check, CheckCode, Movement } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { box, check, simpleStudy, twoCases } from "@/test/studies";

import { describeAxis, describeCheck, destinationOf, LINES, lineOf, withoutLost } from "./checks";
import { withoutElement } from "./edit";

const { t } = i18next;
const CODES = openapi.components.schemas.CheckCode.enum as CheckCode[];
const plain = (text: string) => text.replace(/\s/g, " ");
/** On the elements that this rule names. */
const example = (code: CheckCode) => {
  const elements: Partial<Record<CheckCode, string[]>> = {
    load_case_empty: ["case"],
    part_free: ["wall"],
    face_missing: ["wall"],
    load_without_direction: ["weight"],
    load_on_support: ["weight", "wall"],
    preserved_thin: ["wall"],
    obstacle_on_preserved: ["tool", "wall"],
  };
  return { found: check(code, { elements: elements[code] ?? [] }), study: { ...simpleStudy, obstacles: [box] } };
};

afterEach(() => i18next.changeLanguage("fr"));

describe("what the engine says", () => {
  it.each(CODES)("%s has a sentence in both languages, and a line", async (code) => {
    const { found, study } = example(code);
    const french = describeCheck(t, found, study, "fr");
    await i18next.changeLanguage("en");
    const english = describeCheck(t, found, study, "en");
    for (const text of [french, english]) {
      expect(text).not.toMatch(/study\.|{{/);
      expect(text).toMatch(/\.$/);
    }
    expect(french).not.toBe(english);
    expect(LINES).toContain(lineOf(found, study));
  });

  it.each(CODES)("%s is corrected one click away", (code) => {
    const { found, study } = example(code);
    expect(destinationOf(found, study)).not.toBeNull();
  });

  it("an obstacle that overlaps something is the one to move", () => {
    const { found, study } = example("obstacle_on_preserved");
    expect(describeCheck(t, found, study, "fr")).toContain("Zone interdite 1 recouvre la matière gardée par Fixation 1");
    expect(destinationOf(found, study)).toEqual({ edit: "tool" });
    expect(lineOf(found, study)).toBe("zones");
  });

  it("a case without any load is the one that receives the next one", () => {
    const empty = check("load_case_empty", { elements: ["shock"] });
    const study = { ...twoCases, load_cases: twoCases.load_cases.map((one) => ({ ...one, loads: [] })) };
    expect(describeCheck(t, empty, study, "fr")).toContain("Choc latéral n'a aucun effort");
    expect(destinationOf(empty, study)).toEqual({ load: "shock" });
    expect(destinationOf(check("single_load_case"), study)).toEqual({ open: "load_case" });
  });

  it("an element is named as in the browser, and opened", () => {
    const found = check("load_on_support", { elements: ["weight", "wall"] });
    expect(describeCheck(t, found, simpleStudy, "fr")).toContain("Effort 1 agit sur une face de Fixation 1");
    expect(destinationOf(found, simpleStudy)).toEqual({ edit: "weight" });
    expect(lineOf(check("face_missing", { elements: ["weight"] }), simpleStudy)).toBe("loads");
    expect(lineOf(check("face_missing", { elements: ["wall"] }), simpleStudy)).toBe("supports");
  });

  it("the volumes are given as masses, in the material of the study", () => {
    const found = check("preserved_too_heavy", { params: { preserved_mm3: 100_000, target_mm3: 5000 } });
    const text = describeCheck(t, found, simpleStudy, "fr");
    expect(plain(text)).toContain("pèsent 124 g, plus que la masse visée de 6,2 g");
  });
});

describe("what was said before an element was deleted", () => {
  const reportOf = (...checks: Check[]) => ({ checks, preserved_volume_mm3: 1, available_volume_mm3: 1 });

  it.each(CODES)("%s never has a hole in its sentence", (code) => {
    const { found, study } = example(code);
    for (const id of found.elements) {
      const left = withoutElement(study, id);
      const later = { ...left, load_cases: left.load_cases.filter((one) => one.id !== id) };
      expect(withoutLost(reportOf(found), later).checks).toEqual([]);
    }
  });

  it("stays as it is when nothing is gone", () => {
    const report = reportOf(check("no_support"), check("load_on_support", { elements: ["weight", "wall"] }));
    expect(withoutLost(report, simpleStudy)).toBe(report);
  });

  it("still holds for the elements that are left, when it is about several", () => {
    const study = { ...simpleStudy, obstacles: [box] };
    const checks = [
      check("part_free", { elements: ["gone", "wall"] }),
      check("obstacles_too_large", { elements: ["gone", "tool"] }),
    ];
    const left = withoutLost(reportOf(...checks), study).checks;
    expect(left.map(({ code, elements }) => [code, elements])).toEqual([
      ["part_free", ["wall"]],
      ["obstacles_too_large", ["tool"]],
    ]);
    expect(destinationOf(left[0] as Check, study)).toEqual({ edit: "wall" });
  });
});

describe("the movements left", () => {
  const free = (...movements: Movement[]) =>
    describeCheck(t, check("part_free", { elements: ["wall"], movements }), simpleStudy, "fr");
  const move = (kind: Movement["kind"], ...axis: [number, number, number]): Movement => ({ kind, axis });

  it("are named after the axes", () => {
    expect(free(move("slide", 1, 0, 0), move("slide", 0, -1, 0), move("turn", 0, 0, 1))).toContain(
      "elle peut encore glisser selon X et Y et tourner autour de Z.",
    );
  });

  it("are given as a vector when they follow none", () => {
    expect(free(move("slide", Math.SQRT1_2, 0, -Math.SQRT1_2))).toContain("glisser selon (0,71 ; 0 ; -0,71)");
  });

  it("are not listed when there are all of them", () => {
    const all = (["slide", "turn"] as const).flatMap((kind) => [move(kind, 1, 0, 0), move(kind, 0, 1, 0), move(kind, 0, 0, 1)]);
    expect(free(...all)).toContain("elle est libre dans tous les sens");
  });

  it("the way of a load is written with its sign", () => {
    expect(describeAxis(t, [0, 0, -1], "fr", true)).toBe("−Z");
    expect(describeAxis(t, [1, 0, 0], "fr", true)).toBe("+X");
  });
});
