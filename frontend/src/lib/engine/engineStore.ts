import { create } from "zustand";

import type { EngineEvent, Job } from "@/lib/api/client";

export type EngineStatus = "connecting" | "ready" | "lost";

interface EngineState {
  status: EngineStatus;
  instanceId: string | null;
  /** Changes with the imported part. */
  modelRevision: number | null;
  job: Job | null;
  /** The engine restarted while a job was active: that job will never finish. */
  jobWasLost: boolean;
  receive: (event: EngineEvent) => void;
  lose: () => void;
  forgetLostJob: () => void;
}

export const isActive = (job: Job | null): boolean =>
  job !== null && ["queued", "running", "cancelling"].includes(job.status);

/** What the engine says about itself. Filled only by the event stream. */
export const useEngine = create<EngineState>()((set) => ({
  status: "connecting",
  instanceId: null,
  modelRevision: null,
  job: null,
  jobWasLost: false,
  receive: (event) =>
    set((state) => {
      const restarted = state.instanceId !== null && state.instanceId !== event.instance_id;
      const jobWasLost = (restarted && isActive(state.job)) || (state.jobWasLost && !isActive(event.job));
      return {
        status: "ready",
        instanceId: event.instance_id,
        modelRevision: event.model_revision,
        job: event.job,
        jobWasLost,
      };
    }),
  lose: () => set({ status: "lost" }),
  forgetLostJob: () => set({ jobWasLost: false }),
}));
