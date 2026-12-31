import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { LoadDirection } from "@/lib/api/client";
import { examplePart } from "@/test/parts";

import { forceDirection, type Surface, surfacesOf, type Vector } from "./direction";

interface Case {
  name: string;
  surfaces: Surface[];
  direction: Partial<LoadDirection> & Pick<LoadDirection, "kind">;
  expected: Vector | null;
}

/** The engine is checked with the same file. */
const CASES = JSON.parse(
  readFileSync(join(import.meta.dirname, "../../../../backend/tests/fixtures/directions.json"), "utf-8"),
) as Case[];

describe("the direction of a load", () => {
  it.each(CASES)("$name", ({ surfaces, direction, expected }) => {
    const found = forceDirection({ vector: null, is_reversed: false, ...direction }, surfaces);
    if (expected === null) expect(found).toBeNull();
    else expect(found?.map((value, i) => Math.abs(value - (expected[i] ?? NaN)) < 1e-9)).toEqual([true, true, true]);
  });

  it("does not exist without a face or for a null vector, while the tool is being filled", () => {
    expect(forceDirection({ kind: "face", vector: null, is_reversed: false }, [])).toBeNull();
    expect(forceDirection({ kind: "vector", vector: [0, 0, 0], is_reversed: false }, [])).toBeNull();
  });
});

it("a hole is recognised by any of its faces, and another cylinder is not a hole", () => {
  expect(surfacesOf(examplePart, [0, 1, 5, 99])).toEqual([
    { kind: "plane", direction: [0, 0, 1] },
    { kind: "other", direction: null },
    { kind: "hole", direction: [0, 0, 1] },
  ]);
});
