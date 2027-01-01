import { beforeEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";
import openapi from "@/lib/api/openapi.json";
import { useProject } from "@/lib/project/projectStore";
import { examplePart as part } from "@/test/parts";
import { emptyStudy } from "@/test/projects";
import { choose, chosen, currentStudy, load, openStudy, shock, simpleStudy, twoCases } from "@/test/studies";

import { typedForce } from "./force";
import { problemOf, WEIGHT } from "./input";
import { shownCase } from "./model";
import { caseName } from "./names";
import { typed } from "./numberInput";
import { useStudyStore } from "./studyStore";

const { t } = i18next;
const store = () => useStudyStore.getState();
const project = () => useProject.getState();
const shown = () => shownCase(currentStudy(), store().shownCaseId).id;
const names = () => currentStudy().load_cases.map((one) => caseName(t, one));
const problem = () => {
  const { tool } = store();
  return tool ? problemOf(t, tool, chosen(), part, currentStudy(), [currentStudy()]) : null;
};

beforeEach(() => openStudy(simpleStudy));

describe("a new load case", () => {
  it("has a name, an importance of 1, and is the one that is shown", () => {
    store().openTool(part, "load_case");
    expect(problem()).toBeNull();
    store().confirm();
    expect(currentStudy().load_cases[1]).toMatchObject({ number: 2, name: null, weight: 1, loads: [] });
    expect(names()).toEqual(["Cas 1", "Cas 2"]);
    expect(shown()).toBe(currentStudy().load_cases[1]?.id);
    expect(project().past).toHaveLength(1);
    project().undo();
    expect(currentStudy()).toEqual(simpleStudy);
    expect(shown()).toBe("case");
  });

  it("keeps the name and the importance that were written", () => {
    store().openTool(part, "load_case");
    store().change({ name: "  Choc latéral " });
    store().change({ weight: typed("0,5") });
    store().confirm();
    expect(currentStudy().load_cases[1]).toMatchObject({ name: "Choc latéral", weight: 0.5 });
  });

  it("leaves the selection alone, but not the faces of a tool that it closes", () => {
    choose(6);
    store().openTool(part, "load_case");
    store().confirm();
    expect(chosen()).toEqual([6]);
    store().openTool(part, "support");
    choose(6, 7);
    store().openTool(part, "load_case");
    expect(chosen()).toEqual([6]);
    store().cancel();
    expect(chosen()).toEqual([6]);
  });

  it("does not suggest a name that someone gave to another case", () => {
    openStudy({ load_cases: [{ ...shock, number: 1, name: "cas 2" }] });
    store().openTool(part, "load_case");
    expect(problem()).toBeNull();
    store().confirm();
    expect(names()).toEqual(["cas 2", "Cas 3"]);
  });
});

describe("what is refused", () => {
  beforeEach(() => openStudy(twoCases));

  it("no name, or the one of another case", () => {
    store().edit(part, "shock");
    for (const name of ["", "  "]) {
      store().change({ name });
      expect(problem()).toEqual({ code: "no_name" });
    }
    store().change({ name: " cas 1" });
    expect(problem()).toEqual({ code: "name_taken", name: "Cas 1" });
    store().change({ name: "choc latéral" }); // its own
    expect(problem()).toBeNull();
    store().change({ name: null });
    store().confirm();
    expect(names()).toEqual(["Cas 1", "Cas 2"]);
  });

  it("an importance out of its limits, which are those of the engine", () => {
    const { minimum, maximum, default: usual } = openapi.components.schemas.LoadCase.properties.weight;
    expect(WEIGHT).toEqual({ min: minimum, max: maximum, usual });
    store().edit(part, "shock");
    for (const text of ["", "x", "0", "0,09", "10,1", "-1"]) {
      store().change({ weight: typed(text) });
      expect(problem(), text).toEqual({ code: "weight" });
    }
    for (const text of ["0,1", "10"]) {
      store().change({ weight: typed(text) });
      expect(problem(), text).toBeNull();
    }
  });
});

describe("a case that exists", () => {
  beforeEach(() => openStudy(twoCases));

  it("keeps its loads when its name or its importance change", () => {
    store().edit(part, "case");
    store().confirm();
    expect(project().past).toEqual([]);
    store().edit(part, "case");
    store().change({ name: "Poids", weight: typed("2") });
    store().confirm();
    expect(currentStudy().load_cases).toEqual([
      { id: "case", number: 1, name: "Poids", weight: 2, loads: [load] },
      twoCases.load_cases[1],
    ]);
  });

  it("is copied with its loads, under a free name", () => {
    store().duplicateCase("shock");
    const copy = currentStudy().load_cases[2];
    expect(copy).toMatchObject({ number: 3, name: "Choc latéral (2)", weight: 2, loads: [{ number: 3, force_n: 50 }] });
    expect(shown()).toBe(copy?.id);
    store().duplicateCase("case");
    expect(names()).toEqual(["Cas 1", "Choc latéral", "Choc latéral (2)", "Cas 4"]);
    const loads = currentStudy().load_cases.flatMap((one) => one.loads);
    expect(loads.map(({ number }) => number)).toEqual([1, 2, 3, 4]);
    expect(new Set(loads.map(({ id }) => id)).size).toBe(4);
    expect(project().past).toHaveLength(2);
  });

  it("goes away with its loads, and comes back with them", () => {
    store().show("shock");
    store().remove("shock");
    expect(currentStudy()).toEqual(simpleStudy);
    expect(shown()).toBe("case");
    project().undo();
    expect(currentStudy()).toEqual(twoCases);
    expect(shown()).toBe("shock");
  });

  it("stays when it is the last one", () => {
    store().remove("shock");
    store().remove("case");
    expect(currentStudy()).toEqual(simpleStudy);
  });

  it("closes its tool if it disappears meanwhile", () => {
    store().edit(part, "shock");
    store().remove("case");
    expect(store().tool).not.toBeNull();
    openStudy(twoCases);
    store().edit(part, "shock");
    store().remove("shock");
    expect(store().tool).toBeNull();
  });
});

describe("the case that is shown", () => {
  beforeEach(() => openStudy(twoCases));

  it("receives the new loads, and leaves the others in their own case", () => {
    store().show("shock");
    choose(6);
    store().openTool(part, "load");
    store().change({ force: typedForce("5", "N") });
    store().confirm();
    expect(currentStudy().load_cases.map(({ loads }) => loads.length)).toEqual([1, 2]);
    store().edit(part, "weight");
    store().show("shock");
    store().confirm();
    expect(currentStudy().load_cases.map(({ loads }) => loads.length)).toEqual([1, 2]);
  });

  it("is the one of the load that is chosen or changed", () => {
    store().select(part, "push");
    expect(shown()).toBe("shock");
    expect(store().selectedId).toBe("push");
    store().edit(part, "weight");
    expect(shown()).toBe("case");
  });

  it("is not a change of the study, and is forgotten with the project", () => {
    store().show("shock");
    expect(project()).toMatchObject({ past: [], unsaved: false });
    useProject.setState({ opened: null });
    expect(store().shownCaseId).toBeNull();
    openStudy(emptyStudy);
    expect(shown()).toBe("case");
  });
});
