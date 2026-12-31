import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api, type OpenProject, type Study } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { ASA, PLA } from "@/test/materials";
import { openedProject } from "@/test/projects";

import { HISTORY_LENGTH, useProject } from "./projectStore";
import { keepProjectSaved, SAVE_DELAY_MS } from "./sync";

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const project = () => useProject.getState();
const study = () => project().opened?.content.study;
const using = (modulus: number): Study => ({ material: { ...PLA, young_modulus_mpa: modulus } });
const use = (modulus: number) => project().change({ study: using(modulus) });
const times = (count: number, act: (index: number) => void) => Array.from({ length: count }, (_, i) => act(i));

let engine: OpenProject | null;
let revision: number;
let stop: () => void;

/** The engine says that something changed, in this tab or in another one. */
const announce = async (answer: OpenProject | null) => {
  engine = answer;
  useEngine.getState().receive({ instance_id: "a", model_revision: 0, project_revision: ++revision, job: null });
  await wait(0);
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.restoreAllMocks();
  vi.spyOn(api, "readProject").mockImplementation(() => Promise.resolve(engine));
  vi.spyOn(api, "saveContent").mockImplementation((change) => {
    engine = { ...openedProject, content: change.content, revision: change.revision + 1 };
    return Promise.resolve(engine);
  });
  useProject.setState(useProject.getInitialState(), true);
  useEngine.setState(useEngine.getInitialState(), true);
  stop = keepProjectSaved();
  revision = 0;
  await announce(openedProject);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("the history of the study", () => {
  it("goes back over 50 changes, then does them again", () => {
    times(50, (i) => use(i + 1));
    times(50, (i) => {
      expect(study()).toEqual(using(50 - i));
      project().undo();
    });
    expect(study()).toEqual(openedProject.content.study);
    times(50, (i) => {
      project().redo();
      expect(study()).toEqual(using(i + 1));
    });
    expect(project().future).toEqual([]);
  });

  it("has nothing to do again after a new change", () => {
    use(1);
    use(2);
    project().undo();
    use(3);
    project().redo();
    expect(study()).toEqual(using(3));
    project().undo();
    expect(study()).toEqual(using(1));
  });

  it("does nothing when it is empty", () => {
    const before = project();
    project().undo();
    project().redo();
    expect(project()).toEqual(before);
  });

  it("forgets the oldest changes", () => {
    times(HISTORY_LENGTH + 20, (i) => use(i));
    times(HISTORY_LENGTH + 20, () => project().undo());
    expect(study()).toEqual(using(19));
    expect(project().future).toHaveLength(HISTORY_LENGTH);
  });

  it("leaves the note alone", () => {
    use(1);
    project().change({ note: "written later" });
    expect(project().past).toHaveLength(1);
    project().undo();
    expect(project().opened?.content).toEqual({ note: "written later", study: openedProject.content.study });
    project().change({ note: "written after that" });
    project().redo();
    expect(project().opened?.content).toEqual({ note: "written after that", study: using(1) });
  });

  it("ignores a change to the same values, whatever their order", () => {
    const { note, ...values } = PLA;
    project().change({ study: { material: { note, ...values } } });
    expect(project().past).toEqual([]);
  });

  it("is saved as any other change", async () => {
    use(1);
    await wait(SAVE_DELAY_MS);
    expect(engine?.content.study).toEqual(using(1));
    project().undo();
    expect(project().unsaved).toBe(true);
    await wait(SAVE_DELAY_MS);
    expect(engine?.content.study).toEqual(openedProject.content.study);
    project().redo();
    await wait(SAVE_DELAY_MS);
    expect(engine?.content.study).toEqual(using(1));
    expect(project()).toMatchObject({ unsaved: false, past: [openedProject.content.study], future: [] });
  });
});

describe("the end of the history", () => {
  beforeEach(async () => {
    use(1);
    use(2);
    project().undo();
    await wait(SAVE_DELAY_MS);
    expect(project()).toMatchObject({ unsaved: false, past: [{}], future: [{}] });
  });

  const later = (changes: Partial<OpenProject>): OpenProject => ({ ...openedProject, ...engine, ...changes });

  it("comes when the project is closed, or opened again", async () => {
    const same = later({ id: "another opening" });
    await announce(same);
    expect(project()).toMatchObject({ opened: same, past: [], future: [] });
    use(3);
    await announce(null);
    expect(project()).toMatchObject({ opened: null, past: [], future: [] });
  });

  it("comes when another tab changes the study", async () => {
    await announce(later({ revision: 9, content: { note: "", study: { material: ASA } } }));
    expect(project()).toMatchObject({ past: [], future: [] });
    expect(study()).toEqual({ material: ASA });
  });

  it("does not come when something else changes: the unit of the part, the note or the name", async () => {
    await announce(later({ revision: 9 }));
    await announce(later({ revision: 10, content: { note: "from elsewhere", study: using(1) } }));
    await announce(later({ name: "Équerre renommée" }));
    expect(project().opened).toMatchObject({ name: "Équerre renommée", content: { note: "from elsewhere" } });
    project().undo();
    expect(study()).toEqual(openedProject.content.study);
  });
});
