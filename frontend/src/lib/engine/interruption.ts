import { create } from "zustand";

import { api, ApiError } from "@/lib/api/client";

import { isActive, useEngine } from "./engineStore";

/** What would stop the analysis that runs: close the project, import another part, or change its size. */
export type Interrupting = "close" | "import" | "unit";

interface InterruptionState {
  /** What waits for an answer. */
  asked: Interrupting | null;
  isStopping: boolean;
  /** Why the analysis could not be stopped. */
  error: ApiError | null;
  /** Stop the analysis, then go on. */
  stop: () => Promise<void>;
  /** Give up what was asked. */
  keep: () => void;
}

const NOTHING = { asked: null, isStopping: false, error: null };

/** The analysis whose result would be lost. */
function runningAnalysis() {
  const { job } = useEngine.getState();
  return job?.kind === "analyse" && isActive(job) ? job : null;
}

let answer: (goesOn: boolean) => void = () => undefined;

export const useInterruption = create<InterruptionState>()((set) => ({
  ...NOTHING,
  stop: async () => {
    const job = runningAnalysis();
    if (!job) return;
    set({ isStopping: true, error: null });
    try {
      await api.cancelJob(job.id); // the event stream says when it has stopped
    } catch (error) {
      if (runningAnalysis()) {
        set({ isStopping: false, error: error instanceof ApiError ? error : new ApiError("internal_error") });
      }
    }
  },
  keep: () => answer(false),
}));

/** Ask the user first, if an analysis runs. True when nothing runs any more: the action may go on. */
export function mayInterrupt(action: Interrupting): Promise<boolean> {
  answer(false); // to the question before, if it is still there
  if (!runningAnalysis()) return Promise.resolve(true);
  return new Promise((resolve) => {
    useInterruption.setState({ ...NOTHING, asked: action });
    const unsubscribe = useEngine.subscribe(() => {
      // An analysis that ends by itself closes the question: a page that changes alone would surprise.
      if (!runningAnalysis()) answer(useInterruption.getState().isStopping);
    });
    answer = (goesOn) => {
      answer = () => undefined;
      unsubscribe();
      useInterruption.setState(NOTHING);
      resolve(goesOn);
    };
  });
}
