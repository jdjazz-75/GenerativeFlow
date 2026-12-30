import { create } from "zustand";

import { api, ApiError, type Job } from "@/lib/api/client";
import { isActive, useEngine } from "@/lib/engine/engineStore";

import { extensionOf, fileNameProblem } from "./files";

interface ImportState {
  /** The request is on its way: its job does not exist yet. */
  sending: boolean;
  /** Why the last request did not even start. */
  refusal: ApiError | null;
  /** The failure of this job has been read, or belongs to the past. */
  closedJobId: string | null;
  importFiles: (files: Iterable<File>) => Promise<void>;
  /** Send a request that starts an import: a file, a chosen solid or a corrected unit. */
  run: (request: () => Promise<Job>) => Promise<void>;
  close: () => void;
}

/** The last job, once it has ended. A running one may still fail: nobody knows why yet. */
function endedJobId() {
  const { job } = useEngine.getState();
  return job && !isActive(job) ? job.id : null;
}

export const useImports = create<ImportState>()((set, get) => ({
  sending: false,
  refusal: null,
  closedJobId: null,
  importFiles: (files) =>
    get().run(async () => {
      const [file, ...others] = files;
      if (!file || others.length > 0) throw new ApiError("several_files");
      const problem = fileNameProblem(file.name);
      if (problem) throw new ApiError(problem, { extension: extensionOf(file.name) });
      return api.importFile(file);
    }),
  run: async (request) => {
    set({ sending: true, refusal: null, closedJobId: endedJobId() });
    try {
      await request();
    } catch (error) {
      set({ refusal: error instanceof ApiError ? error : new ApiError("internal_error") });
    } finally {
      set({ sending: false });
    }
  },
  close: () => set({ refusal: null, closedJobId: endedJobId() }),
}));
