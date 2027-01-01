import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { api, ApiError, type OpenProject } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { openedProject } from "@/test/projects";

import { useProjectActions } from "./actionStore";
import { useProject } from "./projectStore";
import { keepProjectSaved, readProject, RETRY_DELAY_MS, SAVE_DELAY_MS, saveNow } from "./sync";

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const project = () => useProject.getState();
const note = () => project().opened?.content.note;
const write = (text: string) => project().change({ note: text });
const announce = (revision: number, instance = "a") =>
  useEngine.getState().receive({ instance_id: instance, model_revision: 0, project_revision: revision, analysis_revision: 0, job: null });

/** What the engine holds: it refuses the same changes as the real one. */
let engine: OpenProject | null;
let stop: () => void;
let save: MockInstance<typeof api.saveContent>;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.restoreAllMocks();
  engine = openedProject;
  vi.spyOn(api, "readProject").mockImplementation(() => Promise.resolve(engine));
  save = vi.spyOn(api, "saveContent").mockImplementation(({ project_id, revision, content }) => {
    if (engine?.id !== project_id || engine.revision !== revision) return Promise.reject(new ApiError("project_changed"));
    engine = { ...engine, content, revision: revision + 1 };
    return Promise.resolve(engine);
  });
  useProject.setState(useProject.getInitialState(), true);
  useProjectActions.setState(useProjectActions.getInitialState(), true);
  useEngine.setState(useEngine.getInitialState(), true);
  stop = keepProjectSaved();
  announce(1);
  await wait(0);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

const hide = () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
};

/** Keep the next request waiting, until the returned function is called. */
function holdSave() {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const answer = save.getMockImplementation();
  save.mockImplementationOnce(async (change) => {
    await held;
    if (!answer) throw new Error("no answer");
    return answer(change);
  });
  return release;
}

describe("the open project", () => {
  it("comes from the engine, and is not sent back", async () => {
    expect(project()).toMatchObject({ opened: openedProject, unsaved: false });
    await wait(10 * SAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
  });

  it("is saved one second after the first change, even while the user is writing", async () => {
    for (let i = 1; i <= 9; i++) {
      write(`${i}`);
      await wait(SAVE_DELAY_MS / 10);
    }
    expect(save).not.toHaveBeenCalled();
    expect(project().unsaved).toBe(true);
    write("10");
    await wait(SAVE_DELAY_MS / 10);
    expect(engine?.content.note).toBe("10");
    expect(project().unsaved).toBe(false);
  });

  it("keeps what is written during a save, and saves it next", async () => {
    write("sent");
    const release = holdSave();
    await wait(SAVE_DELAY_MS);
    write("sent, then more");
    release();
    announce(2); // the echo of this save must not bring the old text back
    await wait(0);
    expect(note()).toBe("sent, then more");
    await wait(SAVE_DELAY_MS);
    expect(engine?.content.note).toBe("sent, then more");
    expect(engine?.revision).toBe(2);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("is saved at once when the page is hidden", async () => {
    write("last words");
    hide();
    await wait(0);
    expect(engine?.content.note).toBe("last words");
    await wait(10 * SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledOnce();
  });

  it("is tried again after a failure, which stays known meanwhile", async () => {
    save.mockRejectedValueOnce(new ApiError("disk_full")).mockRejectedValueOnce(new ApiError("disk_full"));
    write("precious");
    await wait(SAVE_DELAY_MS);
    expect(project()).toMatchObject({ unsaved: true, saveError: { code: "disk_full" } });
    await wait(RETRY_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
    expect(project().saveError?.code).toBe("disk_full");
    await wait(RETRY_DELAY_MS);
    expect(engine?.content.note).toBe("precious");
    expect(project()).toMatchObject({ unsaved: false, saveError: null });
  });

  it("follows the changes of another tab", async () => {
    engine = { ...openedProject, revision: 1, content: { ...openedProject.content, note: "from elsewhere" } };
    announce(2);
    await wait(0);
    expect(note()).toBe("from elsewhere");
  });

  it("follows what is not written by the user, and keeps what is being written", async () => {
    write("not saved yet");
    engine = { ...openedProject, name: "Équerre renommée", part_id: "in inches", needs_thumbnail: true };
    announce(2);
    await wait(0);
    const content = { ...openedProject.content, note: "not saved yet" };
    expect(project()).toMatchObject({ opened: { ...engine, content }, unsaved: true });
    await wait(SAVE_DELAY_MS);
    expect(engine.content.note).toBe("not saved yet");
  });

  it("never replaces a more recent change", async () => {
    engine = { ...openedProject, revision: 1, content: { ...openedProject.content, note: "more recent" } };
    write("late");
    await wait(SAVE_DELAY_MS);
    expect(engine.content.note).toBe("more recent");
    expect(project()).toMatchObject({ unsaved: false, saveError: null });
    expect(note()).toBe("more recent");
    await wait(10 * SAVE_DELAY_MS);
    expect(save).toHaveBeenCalledOnce();
  });

  it("is closed when the engine has restarted, and asked until it answers", async () => {
    vi.mocked(api.readProject).mockRejectedValueOnce(new ApiError("engine_unreachable"));
    engine = null;
    announce(0, "b");
    await wait(0);
    expect(project().opened).toEqual(openedProject);
    await wait(1000);
    expect(project().opened).toBeNull();
  });

  it("ignores an answer that arrives after a later one", async () => {
    let answerLate: (late: OpenProject) => void = () => {};
    vi.mocked(api.readProject).mockImplementationOnce(() => new Promise((resolve) => (answerLate = resolve)));
    void readProject();
    engine = null;
    announce(2);
    await wait(0);
    answerLate(openedProject);
    await wait(0);
    expect(project().opened).toBeNull();
  });
});

describe("an action that needs everything to be saved", () => {
  it("waits for the changes, those made meanwhile included", async () => {
    write("one");
    const release = holdSave();
    const saved = saveNow();
    write("two");
    release();
    await saved;
    expect(engine?.content.note).toBe("two");
  });

  it("closes the project once it is saved", async () => {
    const close = vi.spyOn(api, "closeProject").mockImplementation(() => {
      expect(engine?.content.note).toBe("done");
      engine = null;
      return Promise.resolve(undefined as never);
    });
    write("done");
    await useProjectActions.getState().close();
    expect(close).toHaveBeenCalledOnce();
    expect(project().opened).toBeNull();
  });

  it("does not close a project that cannot be saved, unless the user insists", async () => {
    const close = vi.spyOn(api, "closeProject").mockImplementation(() => {
      engine = null;
      return Promise.resolve(undefined as never);
    });
    save.mockRejectedValue(new ApiError("project_folder_missing"));
    write("nowhere to go");
    await useProjectActions.getState().close();
    expect(close).not.toHaveBeenCalled();
    expect(useProjectActions.getState().failure).toMatchObject({ action: "close", error: { code: "project_folder_missing" } });
    expect(note()).toBe("nowhere to go");

    await useProjectActions.getState().closeUnsaved();
    expect(project()).toMatchObject({ opened: null, unsaved: false, saveError: null });
    expect(useProjectActions.getState().failure).toBeNull();
  });
});
