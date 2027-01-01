import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { BufferGeometry } from "three";

import { api, ApiError, type Part, type Study } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { surfaceOf } from "@/viewer/partGeometry";

import { keptRegions } from "./preserved";
import { useStillness } from "./useStillness";

/** The matter that this study preserves, around the origin of the part. Null when there is none. */
export function usePreservedMesh(part: Part | null, study: Study | null): BufferGeometry | null {
  const regions = useMemo(() => (study ? keptRegions(study) : []), [study]);
  const [partId, studyId] = [part?.id, study?.id];
  const isPartOfProject = useProject(({ opened }) => opened?.part_id === partId);
  const instanceId = useEngine((state) => state.instanceId);
  const isReady = useEngine((state) => state.status === "ready");
  const isStill = useStillness(JSON.stringify(regions));
  const isEmpty = regions.length === 0;
  const { data } = useQuery({
    queryKey: ["preserved-mesh", instanceId, partId, studyId, regions],
    queryFn: ({ signal }) => (partId ? api.preservedMesh(partId, regions, signal) : null),
    enabled: isReady && isPartOfProject && partId !== undefined && !isEmpty && isStill,
    placeholderData: (previous, of) => (of?.queryKey[2] === partId && of?.queryKey[3] === studyId ? previous : undefined),
    staleTime: Infinity,
    gcTime: 0, // may be large, and the engine remembers the last one
    structuralSharing: false,
    retry: (_, error) => error instanceof ApiError && error.code === "engine_unreachable",
    retryDelay: 1000,
  });
  const surface = useMemo(() => (data && !isEmpty ? surfaceOf(data) : null), [data, isEmpty]);
  useEffect(() => () => surface?.dispose(), [surface]);
  return surface;
}
