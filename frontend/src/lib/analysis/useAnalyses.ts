import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { type Analysis, api, ApiError, type CaseResult } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useModel } from "@/lib/model/useModel";
import { useProject } from "@/lib/project/projectStore";
import { shownCase, useStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";

import { isOutdated } from "./freshness";
import { parseSurface } from "./surfaceFile";

const isUnreachable = (error: unknown) => error instanceof ApiError && error.code === "engine_unreachable";

/** The analyses of the open project, once its part is the one on the screen. */
function useAnalyses(): readonly Analysis[] {
  const { part } = useModel();
  const isPartOfProject = useProject(({ opened }) => opened?.part_id === part?.id);
  const instanceId = useEngine((state) => state.instanceId);
  const revision = useEngine((state) => state.analysisRevision);
  const partId = isPartOfProject ? part?.id : undefined;
  const query = useQuery({
    queryKey: ["analyses", partId, instanceId, revision] as const,
    queryFn: api.listAnalyses,
    enabled: instanceId !== null && partId !== undefined,
    // While the new list arrives, nothing blinks. But nothing is shown on another part.
    placeholderData: (previous, of) => (of?.queryKey[1] === partId ? previous : undefined),
    staleTime: Infinity, // the event stream says when to read it again
    retry: (_, error) => isUnreachable(error),
    retryDelay: 1000,
  });
  return (partId !== undefined && query.data) || [];
}

export interface ShownAnalysis {
  analysis: Analysis;
  /** The study has changed since, on something that counts. */
  isOutdated: boolean;
  /** Of the load case that is shown. */
  result: CaseResult;
  /** Its place in the file of values. */
  caseIndex: number;
}

/** The last analysis of the study on the screen, and the load case shown in the step of the study. */
export function useShownAnalysis(): ShownAnalysis | null {
  const study = useStudy();
  const analyses = useAnalyses();
  const wantedId = useStudyStore((state) => state.shownCaseId);
  return useMemo(() => {
    const analysis = study && analyses.find((one) => one.study.id === study.id);
    if (!analysis) return null;
    // A case that was deleted since can still be looked at. One that was added since is not there yet.
    const places = [wantedId, shownCase(study, wantedId).id].map((id) =>
      analysis.cases.findIndex(({ case_id }) => case_id === id),
    );
    const caseIndex = places.find((place) => place >= 0) ?? 0;
    const result = analysis.cases[caseIndex];
    return result ? { analysis, isOutdated: isOutdated(analysis.study, study), result, caseIndex } : null;
  }, [study, analyses, wantedId]);
}

/** Its values at each point of the part. Null while they arrive. */
export function useSurface(analysisId: string | null) {
  return useQuery({
    queryKey: ["surface", analysisId],
    queryFn: async () => (analysisId ? parseSurface(await api.loadSurface(analysisId)) : null),
    enabled: analysisId !== null,
    staleTime: Infinity,
    gcTime: 0, // tens of megabytes, that the browser keeps on the disk anyway
    structuralSharing: false,
    retry: (_, error) => isUnreachable(error),
    retryDelay: 1000,
  });
}
