import { beforeEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";
import openapi from "@/lib/api/openapi.json";
import { useProject } from "@/lib/project/projectStore";
import { examplePart as part } from "@/test/parts";
import { emptyStudy, openedProject } from "@/test/projects";
import { choose, chosen, currentStudy, load, openStudy, simpleStudy, support } from "@/test/studies";

import { typedForce } from "./force";
import { MAX_FORCE_N, MAX_THICKNESS_MM, problemOf } from "./input";
import { TARGET_PERCENT } from "./mass";
import { typed } from "./numberInput";
import { MAX_MM } from "./obstacles";
import { useStudyStore } from "./studyStore";

const store = () => useStudyStore.getState();
const project = () => useProject.getState();
const problem = () => {
  const { tool } = store();
  return tool && problemOf(i18next.t, tool, chosen(), part, currentStudy(), [currentStudy()])?.code;
};

describe("a new element", () => {
  beforeEach(() => openStudy());

  it("takes the faces already chosen, and the study only changes once", () => {
    choose(5, 4);
    store().openTool(part, "support");
    store().change({ type: "sliding" });
    store().change({ thickness: typed("4,5") });
    expect(currentStudy()).toEqual(emptyStudy);
    store().confirm();
    const [added] = currentStudy().supports;
    expect(added).toMatchObject({ number: 1, faces: [4, 5], kind: "sliding", preserved_thickness_mm: 4.5 });
    expect(added?.id).toMatch(/^[\w-]{1,64}$/);
    expect(project().past).toHaveLength(1);
    expect(store().tool).toBeNull();
    expect(chosen()).toEqual([]);
    project().undo();
    expect(currentStudy()).toEqual(emptyStudy);
  });

  it("is a load that pushes on its face unless told otherwise", () => {
    store().openTool(part, "load");
    choose(0);
    expect(problem()).toBe("no_force");
    store().change({ force: typedForce("10", "kg") });
    expect(problem()).toBeUndefined();
    store().confirm();
    expect(currentStudy().load_cases[0]?.loads).toMatchObject([
      { number: 1, faces: [0], force_n: 98.1, direction: load.direction, preserved_thickness_mm: 3 },
    ]);
  });

  it("leaves nothing when it is given up", () => {
    choose(6);
    store().openTool(part, "support");
    choose(6, 7);
    store().cancel();
    expect(store().tool).toBeNull();
    expect(chosen()).toEqual([6]);
    expect(project()).toMatchObject({ past: [], unsaved: false });
  });

  it("takes the place of another open tool, with its faces", () => {
    choose(6);
    store().openTool(part, "support");
    choose(6, 7);
    store().openTool(part, "load");
    expect(store().tool?.kind).toBe("load");
    expect(chosen()).toEqual([6, 7]);
    store().cancel();
    expect(chosen()).toEqual([6]);
  });
});

describe("an element that is changed", () => {
  beforeEach(() => openStudy(simpleStudy));

  it("starts from its values, and is no change when nothing was touched", () => {
    store().edit(part, "weight");
    expect(chosen()).toEqual([0]);
    expect(problem()).toBeUndefined();
    store().confirm();
    expect(currentStudy()).toEqual(simpleStudy);
    expect(project()).toMatchObject({ past: [] });
  });

  it("keeps its identifier and its number", () => {
    store().edit(part, "wall");
    choose(6);
    store().change({ type: "sliding" });
    store().confirm();
    expect(currentStudy().supports).toEqual([{ ...support, faces: [6], kind: "sliding" }]);
  });

  it("only offers the faces that the part has", () => {
    openStudy({ supports: [{ ...support, faces: [4, 5, 99] }] });
    store().edit(part, "wall");
    expect(chosen()).toEqual([4, 5]);
    store().edit(part, "unknown");
    expect(store().tool?.id).toBe("wall");
  });

  it("closes its tool if it disappears meanwhile", () => {
    store().edit(part, "wall");
    store().remove("weight");
    expect(store().tool).not.toBeNull();
    store().remove("wall");
    expect(store().tool).toBeNull();
    expect(currentStudy().supports).toEqual([]);
    expect(project().past).toHaveLength(2);
  });
});

describe("an open tool is given up", () => {
  beforeEach(() => {
    openStudy(simpleStudy);
    choose(6);
    store().openTool(part, "support");
  });
  const { opened } = { opened: openedProject };

  it("when the project is closed, or another one opened", () => {
    store().toggle("wall");
    useProject.setState({ opened: null });
    expect(store()).toMatchObject({ tool: null, hidden: new Set() });
    openStudy(simpleStudy);
    store().openTool(part, "support");
    useProject.setState({ opened: { ...opened, id: "another" } });
    expect(store().tool).toBeNull();
  });

  it("when the part changes, whose faces are no longer those that were chosen", () => {
    useProject.setState({ opened: { ...opened, part_id: "in inches" } });
    expect(store().tool).toBeNull();
  });

  it("when another study is shown", () => {
    project().change({ studies: [simpleStudy, { ...emptyStudy, id: "second", number: 2 }] });
    expect(store().tool).not.toBeNull();
    project().change({ active_study_id: "second" });
    expect(store().tool).toBeNull();
  });

  it("but not when the project is saved or renamed", () => {
    useProject.setState(({ opened: current }) => ({ opened: current && { ...current, name: "Autre", revision: 3 } }));
    expect(store().tool).not.toBeNull();
  });
});

describe("the choice in the browser", () => {
  beforeEach(() => openStudy(simpleStudy));

  it("selects the faces in the 3D view, until something else is selected", () => {
    store().select(part, "wall");
    expect(store().selectedId).toBe("wall");
    expect(chosen()).toEqual([4, 5]);
    choose(4, 5);
    expect(store().selectedId).toBeNull();
  });

  it("does not take the faces of an open tool away", () => {
    choose(6);
    store().openTool(part, "support");
    store().select(part, "weight");
    expect(chosen()).toEqual([6]);
  });
});

describe("what is refused", () => {
  beforeEach(() => openStudy(simpleStudy));

  it("a support without a face, on the face of another one, or without any thickness", () => {
    store().openTool(part, "support");
    expect(problem()).toBe("no_face");
    choose(6, 5);
    expect(problem()).toBe("already_fixed");
    choose(6);
    expect(problem()).toBeUndefined();
    for (const wrong of ["", "0", "-1", "1000,1", "x"]) {
      store().change({ thickness: typed(wrong) });
      expect(problem(), wrong).toBe("thickness");
    }
    store().change({ thickness: typed("1 000") });
    expect(problem()).toBeUndefined();
    store().edit(part, "wall"); // its own faces are not those of another support
    expect(problem()).toBeUndefined();
  });

  it("a load that is null, backwards or absurd", () => {
    choose(0);
    store().openTool(part, "load");
    const problemWith = (text: string) => {
      store().change({ force: typedForce(text, "N") });
      return problem();
    };
    expect(["", "x", "0", "-5", "0,0000001", "1000001"].map(problemWith)).toEqual([
      "no_force",
      "no_force",
      "force_sign",
      "force_sign",
      "force_sign",
      "force_large",
    ]);
    expect(problemWith("1000000")).toBeUndefined();
  });

  it("a load that points nowhere", () => {
    choose(0, 6);
    store().openTool(part, "load");
    store().change({ force: typedForce("1", "N") });
    expect(problem()).toBe("no_direction");
    store().change({ direction: "vector" });
    expect(problem()).toBe("vector_null");
    store().change({ components: [typed("1"), typed("x"), typed("")] });
    expect(problem()).toBe("vector");
    store().change({ components: [typed("1"), typed("-2,5"), typed("0")] });
    expect(problem()).toBeUndefined();
    store().confirm();
    expect(currentStudy().load_cases[0]?.loads[1]?.direction).toEqual({
      kind: "vector",
      vector: [1, -2.5, 0],
      is_reversed: false,
    });
  });

  it("exactly what the engine refuses", () => {
    const { Length, Load, Place, Study, Thickness } = openapi.components.schemas;
    expect(Length).toMatchObject({ exclusiveMinimum: 0, maximum: MAX_MM });
    expect(Place).toMatchObject({ minimum: -MAX_MM, maximum: MAX_MM });
    expect(Load.properties.force_n).toMatchObject({ exclusiveMinimum: 0, maximum: MAX_FORCE_N });
    expect(Thickness).toMatchObject({ exclusiveMinimum: 0, maximum: MAX_THICKNESS_MM });
    const { min: minimum, max: maximum } = TARGET_PERCENT;
    expect(Study.properties.target_mass_percent).toMatchObject({ minimum, maximum });
  });
});
