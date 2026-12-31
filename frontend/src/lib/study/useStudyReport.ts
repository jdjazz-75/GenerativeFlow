import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api, ApiError, type StudyReport } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useModel } from "@/lib/model/useModel";
import { useProject } from "@/lib/project/projectStore";

import { useStudy } from "./model";

/** Several changes in a row are only checked once. */
const DELAY_MS = 150;

interface CheckedStudy {
  /** The last one received. It may be about the study as it was before the last change. */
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
    queryKey: ["study-report", instanceId, partId, study],
    queryFn: ({ signal }) => (partId && study ? api.checkStudy(partId, study, signal) : null),
    enabled: isReady && isPartOfProject && partId !== undefined && study !== undefined && isStill,
    placeholderData: (previous, of) => (of?.queryKey[2] === partId ? previous : undefined),
    staleTime: Infinity,
    gcTime: 60_000, // undoing a change finds its answer again
    retry: (_, error) => error instanceof ApiError && error.code === "engine_unreachable",
    retryDelay: 1000,
  });
  const isCurrent = query.isSuccess && !query.isPlaceholderData;
  const state = isCurrent ? "current" : query.isError && !query.isFetching ? "failed" : "pending";
  return { report: query.data ?? null, state, error: query.error, retry: () => void query.refetch() };
}

/** False just after a change. */
function useStillness(value: unknown) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled === value;
}
