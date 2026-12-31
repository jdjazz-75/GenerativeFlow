import { beforeEach, describe, expect, it } from "vitest";

import { useProject } from "@/lib/project/projectStore";
import { examplePart as part } from "@/test/parts";
import { currentStudy, load, openStudy, region, simpleStudy, twoCases, withLoads } from "@/test/studies";

import { withoutElement } from "./edit";
import { facesOfHolesToKeep, keepersOf, keptRegions } from "./preserved";
import { useStudyStore } from "./studyStore";

const withRegion = { ...simpleStudy, preserved: [region] };

describe("the matter to preserve", () => {
  it("is under the faces of the supports and of the loads, in every case", () => {
    expect(keptRegions(simpleStudy)).toEqual([{ faces: [0, 4, 5], thickness_mm: 3 }]);
    expect(keptRegions(twoCases)).toEqual([{ faces: [0, 4, 5, 6], thickness_mm: 3 }]);
    expect(keptRegions({ ...simpleStudy, supports: [], ...withLoads() })).toEqual([]);
  });

  it("the thickest one wins on a face that is kept several times", () => {
    expect(keptRegions(withRegion)).toEqual([
      { faces: [0], thickness_mm: 3 },
      { faces: [4, 5, 6], thickness_mm: 5 },
    ]);
    const thin = { ...simpleStudy, preserved: [{ ...region, thickness_mm: 1 }] };
    expect(keptRegions(thin)).toEqual([
      { faces: [6], thickness_mm: 1 },
      { faces: [0, 4, 5], thickness_mm: 3 },
    ]);
  });

  it("a face that was also chosen is still kept without its support", () => {
    expect(keptRegions(withoutElement(withRegion, "wall"))).toContainEqual({ faces: [4, 5, 6], thickness_mm: 5 });
    expect(keptRegions(withoutElement(simpleStudy, "wall"))).toEqual([{ faces: [0], thickness_mm: 3 }]);
  });

  it("is asked in the same words when only a force changes", () => {
    const stronger = { ...withRegion, ...withLoads({ ...load, force_n: 500 }) };
    expect(JSON.stringify(keptRegions(stronger))).toBe(JSON.stringify(keptRegions(withRegion)));
  });

  it("the elements that already keep a face are known", () => {
    const names = (faces: number[], ownId: string | null) =>
      keepersOf(withRegion, faces, ownId).map(({ element }) => element.id);
    expect(names([4, 5], null)).toEqual(["wall", "zone"]);
    expect(names([4, 5], "zone")).toEqual(["wall"]);
    expect(names([7], null)).toEqual([]);
  });
});

describe("keeping every hole", () => {
  const preserveHoles = () => useStudyStore.getState().preserveHoles(part);
  beforeEach(() => openStudy(simpleStudy));

  it("adds one region with all of them, even those that a support keeps for now", () => {
    preserveHoles();
    expect(currentStudy().preserved).toMatchObject([{ number: 1, faces: [3, 4, 5, 6, 7], thickness_mm: 3 }]);
    expect(useProject.getState().past).toHaveLength(1);
  });

  it("leaves out those that were already chosen", () => {
    openStudy(withRegion);
    expect(facesOfHolesToKeep(part, currentStudy())).toEqual([3, 7]);
    preserveHoles();
    expect(currentStudy().preserved).toMatchObject([region, { number: 2, faces: [3, 7] }]);
    preserveHoles();
    expect(currentStudy().preserved).toHaveLength(2);
    expect(useProject.getState().past).toHaveLength(1);
  });

  it("does nothing on a part without any hole", () => {
    const plain = { ...part, holes: [] };
    openStudy(simpleStudy, plain);
    useStudyStore.getState().preserveHoles(plain);
    expect(currentStudy()).toEqual(simpleStudy);
  });
});
