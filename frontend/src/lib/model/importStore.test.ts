import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, type Job } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { openedProject } from "@/test/projects";

import { useImports } from "./importStore";

const job: Job = {
  id: "1",
  kind: "import_step",
  status: "queued",
  progress: 0,
  stage: null,
  result: null,
  error: null,
};
const file = (name: string) => new File(["content"], name);
const imports = () => useImports.getState();

beforeEach(() => {
  vi.restoreAllMocks();
  useImports.setState(useImports.getInitialState());
  useEngine.setState({ ...useEngine.getInitialState(), job: { ...job, id: "previous", status: "failed" } });
});

describe("imports", () => {
  it("sends one STEP file and forgets the previous failure", async () => {
    const send = vi.spyOn(api, "importFile").mockResolvedValue(job);
    const step = file("part.step");
    const sent = imports().importFiles([step]);
    expect(imports().sending).toBe(true);
    await sent;
    expect(send).toHaveBeenCalledExactlyOnceWith(step);
    expect(imports()).toMatchObject({ sending: false, refusal: null, closedJobId: "previous" });
  });

  it.each([
    [["part.stl"], "mesh_format"],
    [["part.txt"], "unsupported_format"],
    [["a.step", "b.step"], "several_files"],
    [[], "several_files"],
  ])("refuses %j without sending it", async (names, code) => {
    const send = vi.spyOn(api, "importFile");
    await imports().importFiles(names.map(file));
    expect(send).not.toHaveBeenCalled();
    expect(imports().refusal?.code).toBe(code);
    imports().close();
    expect(imports().refusal).toBeNull();
  });

  it("saves the open project first, and sends nothing when it cannot be saved", async () => {
    const send = vi.spyOn(api, "importFile").mockResolvedValue(job);
    const save = vi.spyOn(api, "saveContent").mockRejectedValue(new ApiError("disk_full"));
    useProject.setState({ opened: openedProject, unsaved: true });
    await imports().importFiles([file("part.step")]);
    expect(save).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    expect(imports()).toMatchObject({ sending: false, refusal: { code: "disk_full" } });
    useProject.setState(useProject.getInitialState(), true);
  });

  it("keeps the refusal of the engine", async () => {
    vi.spyOn(api, "importFile").mockRejectedValue(new ApiError("job_busy"));
    await imports().importFiles([file("part.step")]);
    expect(imports()).toMatchObject({ sending: false, refusal: { code: "job_busy" } });
  });

  it("does not take the failure of a running import for a known one", async () => {
    useEngine.setState({ job: { ...job, id: "current", status: "running" } });
    vi.spyOn(api, "importFile").mockRejectedValue(new ApiError("job_busy"));
    await imports().importFiles([file("part.step")]);
    expect(imports().closedJobId).toBeNull();
    imports().close();
    expect(imports()).toMatchObject({ refusal: null, closedJobId: null });
  });
});
