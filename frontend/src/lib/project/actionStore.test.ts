import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, type Job, type OpenProject } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useInterruption } from "@/lib/engine/interruption";
import { openedProject } from "@/test/projects";

import { deleteProject, renameProject, useProjectActions } from "./actionStore";
import { useProject } from "./projectStore";

const calls: string[] = [];
let stored: OpenProject | null;

const saveContent = vi.spyOn(api, "saveContent");
const duplicate = vi.spyOn(api, "duplicateProject");
const actions = () => useProjectActions.getState();
const opened = () => useProject.getState().opened;

beforeEach(() => {
  calls.length = 0;
  stored = openedProject;
  useProjectActions.setState(useProjectActions.getInitialState(), true);
  useEngine.setState(useEngine.getInitialState(), true);
  useProject.setState({ ...useProject.getInitialState(), opened: openedProject });
  vi.spyOn(api, "readProject").mockImplementation(() => Promise.resolve(stored));
  saveContent.mockReset().mockImplementation((change) => {
    calls.push("save");
    stored = { ...openedProject, revision: change.revision + 1, content: change.content };
    return Promise.resolve(stored);
  });
  duplicate.mockReset().mockImplementation((name) => {
    calls.push(`duplicate ${name}`);
    return Promise.resolve({ name: `${name} (2)` });
  });
  vi.spyOn(api, "renameProject").mockImplementation((name, newName) => {
    calls.push(`rename ${name}`);
    if (stored?.name === name) stored = { ...stored, name: newName };
    return Promise.resolve(undefined);
  });
  vi.spyOn(api, "deleteProject").mockImplementation((name) => {
    calls.push(`delete ${name}`);
    if (stored?.name === name) stored = null;
    return Promise.resolve(undefined);
  });
});

describe("renaming", () => {
  it("changes the name of the open project, and nothing that is being written", async () => {
    useProject.getState().change({ note: "en cours" });
    await renameProject("Équerre", "Support");
    expect(opened()).toMatchObject({ id: "opening", name: "Support", revision: 0, content: { note: "en cours" } });
    expect(useProject.getState().unsaved).toBe(true);
  });

  it("leaves the open project alone when it is about another one", async () => {
    await renameProject("Bride", "Support");
    expect(opened()).toBe(openedProject);
  });
});

describe("duplicating", () => {
  it("copies the last words of the open project, and tells where the copy is", async () => {
    useProject.getState().change({ note: "dernier mot" });
    await actions().duplicate("Équerre");
    expect(calls).toEqual(["save", "duplicate Équerre"]);
    expect(actions().copied).toEqual({ name: "Équerre (2)", originalId: "opening" });
    expect(opened()?.name).toBe("Équerre");
    await actions().showFolder("Équerre").catch(() => undefined);
    expect(actions().copied).toBeNull(); // read since
  });

  it("does not wait for the open project when it is about another one", async () => {
    useProject.getState().change({ note: "en cours" });
    await actions().duplicate("Bride");
    expect(calls).toEqual(["duplicate Bride"]);
    expect(actions().copied).toBeNull(); // seen in the list
  });

  it("makes one copy at a time", async () => {
    const first = actions().duplicate("Équerre");
    expect(actions().isCopying).toBe(true);
    await actions().duplicate("Équerre");
    await first;
    expect(calls).toEqual(["duplicate Équerre"]);
    expect(actions().isCopying).toBe(false);
  });

  it("says why there is no copy", async () => {
    duplicate.mockRejectedValueOnce(new ApiError("disk_full"));
    await actions().duplicate("Équerre");
    expect(actions()).toMatchObject({ copied: null, isCopying: false, failure: { action: "duplicate" } });
  });
});

describe("closing", () => {
  const analysis: Job = {
    id: "1",
    kind: "analyse",
    status: "running",
    progress: 0.4,
    stage: "solving",
    result: null,
    error: null,
  };

  it("waits until the user has accepted to lose the analysis that runs", async () => {
    vi.spyOn(api, "closeProject").mockImplementation(() => {
      calls.push("close");
      stored = null;
      return Promise.resolve(undefined);
    });
    vi.spyOn(api, "cancelJob").mockResolvedValue({ ...analysis, status: "cancelling" });
    useEngine.setState({ job: analysis });
    useProject.getState().change({ note: "dernier mot" });

    const refused = actions().close();
    useInterruption.getState().keep();
    await refused;
    expect(calls).toEqual([]);
    expect(opened()).toBeTruthy();

    const closed = actions().close();
    await useInterruption.getState().stop();
    expect(calls).toEqual([]);
    useEngine.setState({ job: { ...analysis, status: "cancelled" } });
    await closed;
    expect(calls).toEqual(["save", "close"]);
    expect(opened()).toBeNull();
  });
});

describe("deleting", () => {
  it("sends the last words along, then shows the home screen", async () => {
    useProject.getState().change({ note: "dernier mot" });
    await deleteProject("Équerre");
    expect(calls).toEqual(["save", "delete Équerre"]);
    expect(opened()).toBeNull();
  });

  it("does not need a project that can be saved", async () => {
    useProject.getState().change({ note: "perdu" });
    saveContent.mockRejectedValue(new ApiError("project_not_saved"));
    await deleteProject("Équerre");
    expect(calls).toEqual(["delete Équerre"]);
    expect(opened()).toBeNull();
  });

  it("does not touch the open project when it is about another one", async () => {
    useProject.getState().change({ note: "en cours" });
    await deleteProject("Bride");
    expect(calls).toEqual(["delete Bride"]);
    expect(opened()?.content.note).toBe("en cours");
  });
});
