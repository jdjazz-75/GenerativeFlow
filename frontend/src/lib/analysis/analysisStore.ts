import { create } from "zustand";

import { api, ApiError, type AnalysisRequest } from "@/lib/api/client";

import type { Field } from "./fields";
import type { Place } from "./probe";

/** The probe is on, for one part: a click reads the values at a point. */
interface Probe {
  partId: string;
  /** Null as long as nothing is read. It outlives the analysis: the next one is read at the same point. */
  place: Place | null;
}

interface AnalysisState {
  /** What the part is coloured with. */
  field: Field;
  show: (field: Field) => void;
  probe: Probe | null;
  toggleProbe: (partId: string) => void;
  /** Null for a click where there is nothing to read. */
  read: (place: Place | null) => void;
  /** One step at a time: forget the point, then leave the probe. */
  stepBack: () => void;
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
  probe: null,
  toggleProbe: (partId) => set(({ probe }) => ({ probe: probe?.partId === partId ? null : { partId, place: null } })),
  read: (place) => set(({ probe }) => ({ probe: probe && { ...probe, place } })),
  stepBack: () => set(({ probe }) => ({ probe: probe?.place ? { ...probe, place: null } : null })),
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

export const useProbeOf = (partId: string | undefined) =>
  useAnalysisStore(({ probe }) => (probe?.partId === partId ? probe : null));
