import { afterEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";
import type { CheckCode, Movement } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { check, simpleStudy, twoCases } from "@/test/studies";

import { describeAxis, describeCheck, destinationOf, LINES, lineOf } from "./checks";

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
  const obstacle = { id: "tool", number: 1, shape: "box" as const, center_mm: [0, 0, 0] as const, size_mm: [1, 1, 1] as const };
  const { center_mm, size_mm, ...others } = obstacle;
  const box = { ...others, center_mm: [...center_mm] as [number, number, number], size_mm: [...size_mm] as [number, number, number] };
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

  it("each correction is one click away, as far as the application already has a tool for it", () => {
    const without = CODES.filter((code) => {
      const { found, study } = example(code);
      return destinationOf(found, study) === null;
    });
    expect(without).toEqual(["obstacle_on_preserved"]); // comes with the obstacle regions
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
