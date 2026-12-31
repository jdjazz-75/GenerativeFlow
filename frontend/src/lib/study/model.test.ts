import { describe, expect, it } from "vitest";

import i18next from "@/i18n";
import { emptyStudy, openedProject } from "@/test/projects";
import { box, cylinder, load, simpleStudy, support, withLoads } from "@/test/studies";
import { examplePart } from "@/test/parts";

import { withLoad, withoutElement, withSupport } from "./edit";
import { activeStudy, elementsOn, nextNumber } from "./model";
import { caseName, describeFaces, describeForce, nameOf, studyName } from "./names";

const { t } = i18next;

describe("the active study", () => {
  const second = { ...emptyStudy, id: "second", number: 2 };
  const content = { ...openedProject.content, studies: [emptyStudy, second] };

  it("is the one the project names, or else the first", () => {
    expect(activeStudy({ ...content, active_study_id: "second" })).toBe(second);
    expect(activeStudy({ ...content, active_study_id: "changed by hand" })).toBe(emptyStudy);
  });
});

describe("numbers and names", () => {
  it("never give the number of something that is still there", () => {
    expect(nextNumber([])).toBe(1);
    expect(nextNumber([{ number: 1 }, { number: 4 }])).toBe(5);
  });

  it("follow the language, unless a name was chosen", async () => {
    expect(studyName(t, emptyStudy)).toBe("Étude 1");
    expect(caseName(t, { name: "Choc latéral", number: 2 })).toBe("Choc latéral");
    expect([nameOf(t, simpleStudy, "wall"), nameOf(t, simpleStudy, "weight")]).toEqual(["Fixation 1", "Effort 1"]);
    await i18next.changeLanguage("en");
    expect([studyName(t, emptyStudy), nameOf(t, simpleStudy, "case")]).toEqual(["Study 1", "Case 1"]);
    await i18next.changeLanguage("fr");
  });

  it("count the holes apart from the faces", () => {
    expect(describeFaces(t, examplePart, [4, 5])).toBe("1 perçage");
    expect(describeFaces(t, examplePart, [0, 1])).toBe("2 faces");
    expect(describeFaces(t, examplePart, [4, 5, 6, 0])).toBe("2 perçages et 1 face");
  });

  it("write a force in the chosen unit", () => {
    expect(describeForce(t, 98.1, "kg", "fr")).toBe("10 kg");
    expect(describeForce(t, 98.1, "N", "fr")).toBe("98,1 N");
    expect(describeForce(t, 32.7, "kg", "en")).toBe("3.333 kg");
  });
});

describe("the changes of a study", () => {
  it("add an element, replace it in its place, and remove it", () => {
    const other = { ...support, id: "other", number: 2 };
    const two = withSupport(withSupport(emptyStudy, support), other);
    expect(two.supports).toEqual([support, other]);
    const changed = { ...support, kind: "sliding" as const };
    expect(withSupport(two, changed).supports).toEqual([changed, other]);
    expect(withoutElement(two, "wall").supports).toEqual([other]);
    expect(emptyStudy.supports).toEqual([]);
  });

  it("put a new load in the chosen case, and leave an old one in its own", () => {
    const [first] = withLoads(load).load_cases;
    if (!first) throw new Error("no case");
    const study = { ...emptyStudy, load_cases: [first, { ...first, id: "shock", number: 2, loads: [] }] };
    const added = withLoad(study, { ...load, id: "side" }, "shock");
    expect(added.load_cases.map(({ loads }) => loads.map(({ id }) => id))).toEqual([["weight"], ["side"]]);
    const moved = withLoad(study, { ...load, force_n: 5 }, "shock");
    expect(moved.load_cases.map(({ loads }) => loads.map(({ force_n }) => force_n))).toEqual([[5], []]);
    expect(withoutElement(added, "side").load_cases[1]?.loads).toEqual([]);
  });
});

it("the elements under the mouse are those that hold all of its faces", () => {
  expect(elementsOn(simpleStudy, [4, 5]).map(({ element }) => element.id)).toEqual(["wall"]);
  expect(elementsOn(simpleStudy, [0]).map(({ element }) => element.id)).toEqual(["weight"]);
  expect(elementsOn(simpleStudy, [0, 4, 5])).toEqual([]);
  expect(elementsOn(simpleStudy, [])).toEqual([]);
  // A cylinder is on its hole, and a box on nothing.
  const guarded = { ...simpleStudy, obstacles: [cylinder, box] };
  expect(elementsOn(guarded, [4, 5]).map(({ element }) => element.id)).toEqual(["wall", "screw"]);
  expect(elementsOn(guarded, [])).toEqual([]);
});
