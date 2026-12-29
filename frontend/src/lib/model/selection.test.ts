import { describe, expect, it } from "vitest";

import type { Hole } from "@/lib/api/client";
import { examplePart as part } from "@/test/parts";

import { afterClick, holeGroups, itemsOf, totalArea, wholeItem } from "./selection";

describe("what a click designates", () => {
  it("is the face, or the whole hole even when it is cut in two", () => {
    expect(wholeItem(part.holes, 0)).toEqual([0]);
    expect(wholeItem(part.holes, 1)).toEqual([1]); // a fillet is not a hole
    expect(wholeItem(part.holes, 4)).toEqual([4, 5]);
    expect(wholeItem(part.holes, 5)).toEqual([4, 5]);
  });
});

describe("selection after a click", () => {
  it("is replaced without Ctrl", () => {
    expect(afterClick([0, 1], [4, 5], false)).toEqual([4, 5]);
    expect(afterClick([4, 5], [4, 5], false)).toEqual([4, 5]);
  });

  it("gains an item with Ctrl, then loses it", () => {
    const both = afterClick([0], [4, 5], true);
    expect(both).toEqual([0, 4, 5]);
    expect(afterClick(both, [4, 5], true)).toEqual([0]);
    expect(afterClick([0], [0], true)).toEqual([]);
  });

  it("is completed when a group is partly chosen", () => {
    expect(afterClick([0, 6], [4, 5, 6, 7], true)).toEqual([0, 6, 4, 5, 7]);
  });
});

describe("description of the selection", () => {
  it("counts a hole once, whatever its number of faces", () => {
    expect(itemsOf(part, [4, 5])).toEqual([{ hole: part.holes[1] }]);
    expect(itemsOf(part, [0, 4, 5, 2])).toEqual([
      { hole: part.holes[1] },
      { face: part.faces[0] },
      { face: part.faces[2] },
    ]);
    expect(itemsOf(part, [])).toEqual([]);
  });

  it("adds the areas of all the faces", () => {
    expect(totalArea(part, [0, 4, 5])).toBeCloseTo(1314.16, 6);
    expect(totalArea(part, [])).toBe(0);
  });
});

describe("groups of holes", () => {
  it("gathers the diameters that are equal to 0.01 mm", () => {
    expect(holeGroups(part.holes).map((group) => [group.diameter_mm, group.holes.map((hole) => hole.number)])).toEqual([
      [3, [1]],
      [5, [2, 3, 4]],
    ]);
    const model = part.holes[0] as Hole;
    const diameters = [5, 5.01, 5.0199, 5.02].map((diameter_mm) => ({ ...model, diameter_mm }));
    expect(holeGroups(diameters).map((group) => group.holes.length)).toEqual([1, 2, 1]);
    expect(holeGroups([])).toEqual([]);
  });

  it("lists every face of the group", () => {
    expect(holeGroups(part.holes)[1]?.faces).toEqual([4, 5, 6, 7]);
  });
});
