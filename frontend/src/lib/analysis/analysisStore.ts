import { create } from "zustand";

import { api, ApiError, type AnalysisRequest } from "@/lib/api/client";

import type { Field } from "./fields";

interface AnalysisState {
  /** What the part is coloured with. */
  field: Field;
  show: (field: Field) => void;
  /** The request is on its way: its job does not exist yet. */
  isStarting: boolean;
  /** Why the last request did not even start. */
  refusal: ApiError | null;
  start: (request: AnalysisRequest) => Promise<void>;
}

/** What the step of the computation shows, and its launch. Nothing here is saved. */
export const useAnalysisStore = create<AnalysisState>()((set, get) => ({
  field: "stress",
  show: (field) => set({ field }),
  isStarting: false,
  refusal: null,
  start: async (request) => {
    if (get().isStarting) return;
    set({ isStarting: true, refusal: null });
    try {
      await api.startAnalysis(request);
    } catch (error) {
      set({ refusal: error instanceof ApiError ? error : new ApiError("internal_error") });
    } finally {
      set({ isStarting: false });
    }
  },
}));
