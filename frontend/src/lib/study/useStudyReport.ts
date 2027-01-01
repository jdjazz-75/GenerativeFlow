import { useQuery } from "@tanstack/react-query";

import { api, ApiError, type StudyReport } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useModel } from "@/lib/model/useModel";
import { useProject } from "@/lib/project/projectStore";

import { withoutLost } from "./checks";
import { useStudy } from "./model";
import { useStillness } from "./useStillness";

interface CheckedStudy {
  /**
   * The last one received. It may be about the study as it was before the last change, but never about
   * another, nor about an element that is gone.
   */
  report: StudyReport | null;
  state: "current" | "pending" | "failed";
  error: unknown;
  retry: () => void;
}

/** What the engine thinks of the study on the screen, saved or not. */
export function useStudyReport(): CheckedStudy {
  const { part } = useModel();
  const study = useStudy();
  const isPartOfProject = useProject(({ opened }) => opened?.part_id === part?.id);
  const instanceId = useEngine((state) => state.instanceId);
  const isReady = useEngine((state) => state.status === "ready");
  const isStill = useStillness(study);
  const partId = part?.id;
  const query = useQuery({
    queryKey: ["study-report", instanceId, partId, study] as const,
    queryFn: ({ signal }) => (partId && study ? api.checkStudy(partId, study, signal) : null),
    enabled: isReady && isPartOfProject && partId !== undefined && study !== undefined && isStill,
    placeholderData: (previous, of) =>
      of?.queryKey[2] === partId && of?.queryKey[3]?.id === study?.id ? previous : undefined,
    staleTime: Infinity,
    gcTime: 60_000, // undoing a change finds its answer again
    retry: (_, error) => error instanceof ApiError && error.code === "engine_unreachable",
    retryDelay: 1000,
  });
  const isCurrent = query.isSuccess && !query.isPlaceholderData;
  const state = isCurrent ? "current" : query.isError && !query.isFetching ? "failed" : "pending";
  const report = query.data && study ? withoutLost(query.data, study) : null;
  return { report, state, error: query.error, retry: () => void query.refetch() };
}
