import { create } from "zustand";

import { api, ApiError, type Job } from "@/lib/api/client";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { mayInterrupt } from "@/lib/engine/interruption";
import { saveNow } from "@/lib/project/sync";

import { extensionOf, fileNameProblem } from "./files";

type Reading = "import_step" | "open_project";

interface ImportState {
  /** The request is on its way: its job does not exist yet. */
  sending: boolean;
  /** Why the last request did not even start. */
  refusal: ApiError | null;
  /** What this request was for. */
  refused: Reading;
  /** The failure of this job has been read, or belongs to the past. */
  closedJobId: string | null;
  importFiles: (files: Iterable<File>) => Promise<void>;
  openProject: (name: string) => Promise<void>;
  /** Send a request that starts reading a part: a file, a chosen solid, a corrected unit or a project. */
  run: (request: () => Promise<Job>, reading?: Reading) => Promise<void>;
  close: () => void;
}

/** The last job, once it has ended. A running one may still fail: nobody knows why yet. */
function endedJobId() {
  const { job } = useEngine.getState();
  return job && !isActive(job) ? job.id : null;
}

/** The one to import, or why none can be. */
function onlyFileOf(files: Iterable<File>): File | ApiError {
  const [file, ...others] = files;
  if (!file || others.length > 0) return new ApiError("several_files");
  const problem = fileNameProblem(file.name);
  return problem ? new ApiError(problem, { extension: extensionOf(file.name) }) : file;
}

export const useImports = create<ImportState>()((set, get) => ({
  sending: false,
  refusal: null,
  refused: "import_step",
  closedJobId: null,
  importFiles: async (files) => {
    const file = onlyFileOf(files);
    const isRefused = file instanceof ApiError;
    // A file that is refused must not stop an analysis first.
    if (!isRefused && !(await mayInterrupt("import"))) return;
    return get().run(() => (isRefused ? Promise.reject(file) : api.importFile(file)));
  },
  openProject: (name) => get().run(() => api.openProject(name), "open_project"),
  run: async (request, reading = "import_step") => {
    set({ sending: true, refusal: null, refused: reading, closedJobId: endedJobId() });
    try {
      await saveNow(); // the open project is about to be replaced
      await request();
    } catch (error) {
      set({ refusal: error instanceof ApiError ? error : new ApiError("internal_error") });
    } finally {
      set({ sending: false });
    }
  },
  close: () => set({ refusal: null, closedJobId: endedJobId() }),
}));
