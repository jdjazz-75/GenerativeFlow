import { describe, expect, it } from "vitest";

import type { Load, Study } from "@/lib/api/client";
import { ASA, PLA } from "@/test/materials";
import { box, load, push, region, shock, support, twoCases, withLoads } from "@/test/studies";

import { isOutdated } from "./freshness";

const [firstCase] = twoCases.load_cases;
if (!firstCase) throw new Error("no case");

const withLoad = (changes: Partial<Load>): Partial<Study> => ({
  load_cases: [{ ...firstCase, loads: [{ ...load, ...changes }] }, shock],
});

describe("an analysis", () => {
  it.each<[string, Partial<Study>]>([
    ["the stiffness of the material", { material: { ...PLA, young_modulus_mpa: 2999 } }],
    ["the way it narrows when it is pulled", { material: { ...PLA, poisson_ratio: 0.3 } }],
    ["another material", { material: ASA }],
    ["the faces of a support", { supports: [{ ...support, faces: [4] }] }],
    ["the kind of a support", { supports: [{ ...support, kind: "sliding" }] }],
    ["one more support", { supports: [support, { ...support, id: "other", number: 2, faces: [7] }] }],
    ["no support", { supports: [] }],
    ["a force", withLoad({ force_n: 98.2 })],
    ["the faces of a load", withLoad({ faces: [0, 1] })],
    ["a reversed load", withLoad({ direction: { ...load.direction, is_reversed: true } })],
    ["the direction of a load", withLoad({ direction: { kind: "x", vector: null, is_reversed: false } })],
    ["a free direction", withLoad({ direction: { kind: "vector", vector: [0, 0, 1], is_reversed: false } })],
    ["one more load", { load_cases: [{ ...firstCase, loads: [load, push] }, shock] }],
    ["one more case", { load_cases: [...twoCases.load_cases, { ...shock, id: "other", number: 3 }] }],
    ["a deleted case", { load_cases: [firstCase] }],
  ])("is outdated by %s", (_, changes) => {
    expect(isOutdated(twoCases, { ...twoCases, ...changes })).toBe(true);
  });

  it.each<[string, Partial<Study>]>([
    ["nothing", {}],
    ["the name of the study", { name: "Plus légère" }],
    ["the target mass", { target_mass_percent: 20 }],
    ["the zones to keep", { preserved: [region] }],
    ["the forbidden zones", { obstacles: [box] }],
    ["the name and the strength of the material", { material: { ...PLA, name: "PLA bis", tensile_strength_mpa: 30 } }],
    ["the matter kept under a support", { supports: [{ ...support, preserved_thickness_mm: 5 }] }],
    ["the order of the faces", { supports: [{ ...support, faces: [5, 4] }] }],
    ["the name and the weight of a case", { load_cases: [{ ...firstCase, name: "Poids", weight: 3 }, shock] }],
    ["the order of the cases", { load_cases: [shock, firstCase] }],
    ["the thickness kept under a load", withLoad({ preserved_thickness_mm: 1 })],
  ])("is not outdated by %s", (_, changes) => {
    expect(isOutdated(twoCases, { ...twoCases, ...changes })).toBe(false);
  });

  it("does not depend on the order of the loads nor of the supports", () => {
    const other = { ...support, id: "other", faces: [7] };
    const both = { ...twoCases, supports: [support, other], ...withLoads(load, push) };
    const swapped = { ...twoCases, supports: [other, support], ...withLoads(push, load) };
    expect(isOutdated(both, swapped)).toBe(false);
  });

  it("is up to date again once the change is undone", () => {
    const changed = { ...twoCases, ...withLoad({ force_n: 10 }) };
    expect(isOutdated(twoCases, changed)).toBe(true);
    expect(isOutdated(twoCases, { ...changed, ...withLoad({}) })).toBe(false);
  });
});
