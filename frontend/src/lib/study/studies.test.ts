import { beforeEach, describe, expect, it } from "vitest";

import i18next from "@/i18n";
import type { Study } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { useProject } from "@/lib/project/projectStore";
import { ASA, PLA } from "@/test/materials";
import { examplePart as part } from "@/test/parts";
import { emptyStudy } from "@/test/projects";
import { box, choose, chosen, currentStudy, cylinder, openStudy, region, simpleStudy, twoCases } from "@/test/studies";

import { changeStudy } from "./edit";
import { typedForce } from "./force";
import { problemOf } from "./input";
import { TARGET_PERCENT } from "./mass";
import { allLoads } from "./model";
import { studyName } from "./names";
import { typed } from "./numberInput";
import { addStudy, deleteStudy, duplicateStudy, showStudy } from "./studies";
import { useStudyStore } from "./studyStore";

const { t } = i18next;
const store = () => useStudyStore.getState();
const project = () => useProject.getState();
const studies = () => project().opened?.content.studies ?? [];
const names = () => studies().map((study) => studyName(t, study));
const shown = () => studyName(t, currentStudy());
const at = (index: number) => studies()[index] as Study;
const problem = () => {
  const { tool } = store();
  return tool && problemOf(t, tool, chosen(), part, currentStudy(), studies());
};
const rename = (id: string, name: string) => {
  store().edit(part, id);
  store().change({ name });
};

/** Everything a study may hold. */
const full: Study = { ...twoCases, preserved: [region], obstacles: [cylinder, { ...box, number: 2 }] };

/** Every identifier of a study, its own included. */
const idsOf = (study: Study) => [
  study.id,
  ...[study.supports, study.load_cases, allLoads(study), study.preserved, study.obstacles].flat().map(({ id }) => id),
];

describe("a new study", () => {
  beforeEach(() => openStudy(full));

  it("starts as the first one did, and is shown at once", () => {
    const before = at(0);
    addStudy(ASA);
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
    expect(shown()).toBe("Étude 2");
    expect(at(0)).toBe(before);
    const [loadCase] = at(1).load_cases;
    expect(at(1)).toEqual({
      ...emptyStudy,
      id: at(1).id,
      number: 2,
      material: ASA,
      load_cases: [{ ...emptyStudy.load_cases[0], id: loadCase?.id }],
    });
    expect(new Set([...idsOf(at(0)), ...idsOf(at(1))]).size).toBe(idsOf(at(0)).length + 2);
    expect(openapi.components.schemas.Study.properties.target_mass_percent.default).toBe(TARGET_PERCENT.usual);
  });

  it("never takes a name that is already on the screen", () => {
    rename("study", "étude 2");
    store().confirm();
    addStudy(PLA);
    expect(names()).toEqual(["étude 2", "Étude 3"]);
    deleteStudy("study");
    addStudy(PLA);
    expect(names()).toEqual(["Étude 3", "Étude 4"]);
  });
});

describe("a copy", () => {
  beforeEach(() => openStudy(full));

  it("has the same content, with other identifiers", () => {
    duplicateStudy("study");
    expect(shown()).toBe("Étude 2");
    const [source, copy] = [at(0), at(1)];
    expect(source).toEqual({ ...emptyStudy, ...full });
    expect(idsOf(copy)).toHaveLength(idsOf(source).length);
    expect(new Set([...idsOf(source), ...idsOf(copy)]).size).toBe(2 * idsOf(source).length);
    // Only the identifiers and the number: numbers of elements, faces and values are the same ones.
    const unnamed = (study: Study) =>
      JSON.stringify({ ...study, number: 0 }, (key, value: unknown) => (key === "id" ? "" : value));
    expect(unnamed(copy)).toBe(unnamed(source));
  });

  it("lives its own life", () => {
    duplicateStudy("study");
    const [source] = studies();
    changeStudy((study) => ({ ...study, material: ASA, supports: [] }));
    expect(at(0)).toBe(source);
    expect(at(1)).toMatchObject({ material: ASA, supports: [] });
  });

  it("of a study that has a name keeps it, with a number", () => {
    openStudy({ name: "Alu" });
    duplicateStudy("study");
    duplicateStudy("study");
    expect(names()).toEqual(["Alu", "Alu (2)", "Alu (3)"]);
    duplicateStudy("unknown");
    expect(studies()).toHaveLength(3);
  });
});

describe("the name of a study", () => {
  beforeEach(() => {
    openStudy(simpleStudy);
    addStudy(PLA);
  });

  it("is changed in a tool, which shows the study it is about", () => {
    choose(6);
    rename("study", "  Version légère ");
    expect(shown()).toBe("Étude 1");
    expect(problem()).toBeNull();
    store().confirm();
    expect(names()).toEqual(["Version légère", "Étude 2"]);
    expect(at(0)).toEqual({ ...emptyStudy, ...simpleStudy, name: "Version légère" });
    expect(chosen()).toEqual([6]); // it is not about any face
    project().undo();
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
  });

  it("is refused when it is empty or already taken, whatever the capitals", () => {
    rename("study", "   ");
    expect(problem()).toEqual({ code: "no_study_name" });
    store().change({ name: "ÉTUDE 2 " });
    expect(problem()).toEqual({ code: "study_name_taken", name: "Étude 2" });
    store().change({ name: "ÉTUDE 1" }); // its own
    expect(problem()).toBeNull();
  });

  it("is given up with the tool", () => {
    rename("study", "Autre");
    store().cancel();
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
    expect(project().past).toHaveLength(1);
  });
});

describe("a study that is deleted", () => {
  beforeEach(() => {
    openStudy({ ...simpleStudy, name: "A" });
    for (const name of ["B", "C"]) {
      addStudy(PLA);
      changeStudy((study) => ({ ...study, name }));
    }
  });

  it("leaves its place to the next one, or to the one before", () => {
    showStudy(at(1).id);
    deleteStudy(at(1).id);
    expect([names(), shown()]).toEqual([["A", "C"], "C"]);
    deleteStudy(at(1).id);
    expect([names(), shown()]).toEqual([["A"], "A"]);
  });

  it("does not change what is shown when it is another one", () => {
    deleteStudy(at(0).id);
    expect([names(), shown()]).toEqual([["B", "C"], "C"]);
  });

  it("comes back whole, and is shown", () => {
    const before = at(0);
    deleteStudy(before.id);
    project().undo();
    expect([names(), shown()]).toEqual([["A", "B", "C"], "A"]);
    expect(at(0)).toEqual(before);
    project().redo();
    expect([names(), shown()]).toEqual([["B", "C"], "C"]);
  });

  it("is never the last one", () => {
    openStudy(simpleStudy);
    deleteStudy("study");
    expect(names()).toEqual(["Étude 1"]);
    expect(project().past).toEqual([]);
  });
});

describe("showing another study", () => {
  beforeEach(() => {
    openStudy(simpleStudy);
    duplicateStudy("study");
  });

  it("is saved, but is not a change to undo", () => {
    useProject.setState({ unsaved: false });
    showStudy("study");
    expect(shown()).toBe("Étude 1");
    expect(project()).toMatchObject({ unsaved: true, past: [{}] });
    useProject.setState({ unsaved: false });
    showStudy("study"); // already there
    expect(project().unsaved).toBe(false);
  });

  it("does not hide what is undone or done again: the study it is about comes first", () => {
    changeStudy((study) => ({ ...study, target_mass_percent: 45 }));
    showStudy("study");
    project().undo();
    expect([shown(), at(1).target_mass_percent]).toEqual(["Étude 2", 30]);
    showStudy("study");
    project().redo();
    expect([shown(), at(1).target_mass_percent]).toEqual(["Étude 2", 45]);
    project().undo();
    project().undo();
    expect([names(), shown()]).toEqual([["Étude 1"], "Étude 1"]);
    project().redo();
    expect([names(), shown()]).toEqual([["Étude 1", "Étude 2"], "Étude 2"]);
  });

  it("closes the tool that is open, and lets go of the element that was chosen", () => {
    choose(6);
    store().openTool(part, "support");
    choose(6, 7);
    showStudy("study");
    expect(store().tool).toBeNull();
    expect(chosen()).toEqual([6]);
    store().select(part, "wall");
    showStudy(at(1).id);
    expect(store().selectedId).toBeNull();
    expect(chosen()).toEqual([]);
  });
});

/** SC-010 */
describe("50 changes of every kind", () => {
  const confirmed = (kind: Parameters<ReturnType<typeof store>["openTool"]>[1], ...faces: number[]) => {
    choose(...faces);
    store().openTool(part, kind);
    if (kind === "load") store().change({ force: typedForce("12,5", "kg") });
    if (kind === "obstacle") store().change({ offset: typed("2") });
    expect(problem(), kind).toBeNull();
    store().confirm();
  };
  const first = <T,>([item]: readonly T[]): T => item as T;
  const round = [
    () => confirmed("support", 6),
    () => confirmed("load", 0),
    () => confirmed("load_case"),
    () => confirmed("preserved", 4, 5),
    () => confirmed("obstacle", 4, 5),
    () => {
      store().edit(part, first(currentStudy().obstacles).id);
      store().change({ isOtherSide: true });
      store().confirm();
    },
    () => store().duplicateCase(first(currentStudy().load_cases).id),
    () => changeStudy((study) => ({ ...study, material: study.material === ASA ? PLA : ASA })),
    () => changeStudy((study) => ({ ...study, target_mass_percent: study.target_mass_percent + 1 })),
    () => duplicateStudy(currentStudy().id),
    () => store().remove(first(currentStudy().supports).id),
    () => {
      showStudy(at(studies().length - 2).id); // not a change: it does not count
      store().remove(first(currentStudy().obstacles).id);
    },
    () => {
      rename(currentStudy().id, `Essai ${project().past.length}`);
      store().confirm();
    },
    () => deleteStudy(currentStudy().id),
    () => addStudy(PLA), // the next round starts on it
  ];

  it("are undone then done again, and give the same studies at the end", () => {
    openStudy();
    const states = [structuredClone(studies())];
    for (let i = 0; i < 50; i++) {
      round[i % round.length]?.();
      states.push(structuredClone(studies()));
      expect(project().past, `change ${i}`).toHaveLength(i + 1);
    }
    for (let i = 49; i >= 0; i--) {
      project().undo();
      expect(studies()).toEqual(states[i]);
    }
    for (let i = 1; i <= 50; i++) {
      project().redo();
      expect(studies()).toEqual(states[i]);
    }
  });
});
