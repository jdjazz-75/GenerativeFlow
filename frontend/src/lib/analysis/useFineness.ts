import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { api, ApiError, type Part, type QualityInfo, type Study, type WallReport } from "@/lib/api/client";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { type FaceElement, faceElementsOf, useStudy } from "@/lib/study/model";
import { thicknessOf } from "@/lib/study/preserved";

/** Below this number of cells, a thickness is only approximated. As in `services/qualities.py`. */
const CELLS_ACROSS = 2;

/** What is too thin for the chosen quality. */
interface Thinness {
  /** Anything below is, in mm. */
  limit_mm: number;
  /** The thinnest wall of the part, when it is. */
  wall: WallReport | null;
  /** What keeps too little matter under its faces. */
  elements: FaceElement[];
  /** The first quality that suits all of them. */
  suited: QualityInfo | undefined;
}

interface Fineness {
  /** Undefined as long as the engine has not answered. */
  qualities: readonly QualityInfo[] | undefined;
  /** The one of the project. */
  chosen: QualityInfo | undefined;
  /** Null when the chosen quality suits everything. */
  thinness: Thinness | null;
}

const limitOf = ({ cell_size_mm }: QualityInfo) => CELLS_ACROSS * cell_size_mm;

function findThinness(
  chosen: QualityInfo,
  qualities: readonly QualityInfo[],
  report: WallReport | undefined,
  study: Study,
): Thinness | null {
  const limit_mm = limitOf(chosen);
  const wall = report && report.thinnest_mm !== null && report.thinnest_mm < limit_mm ? report : null;
  const elements = faceElementsOf(study).filter((item) => thicknessOf(item) < limit_mm);
  if (!wall && elements.length === 0) return null;
  const thinnest = Math.min(wall?.thinnest_mm ?? Infinity, ...elements.map(thicknessOf));
  return { limit_mm, wall, elements, suited: qualities.find((quality) => limitOf(quality) <= thinnest) };
}

const retry = {
  retry: (_: number, error: unknown) => error instanceof ApiError && error.code === "engine_unreachable",
  retryDelay: 1000,
};

/** How finely the part can be computed, and whether that is fine enough for its thin places. */
export function useFineness(part: Part | null): Fineness {
  const study = useStudy();
  const quality = useProject(({ opened }) => opened?.content.quality);
  const partId = part?.id;
  const isPartOfProject = useProject(({ opened }) => opened?.part_id === partId);
  const instanceId = useEngine((state) => state.instanceId);
  const isReady = useEngine((state) => state.status === "ready");
  const isBusy = useEngine(({ job }) => isActive(job));
  const enabled = isReady && isPartOfProject && partId !== undefined;
  const { data: qualities } = useQuery({
    queryKey: ["qualities", instanceId, partId, isBusy],
    queryFn: async () => {
      const found = await api.readQualities();
      // A computation holds memory that it gives back at its end, and none can start before.
      return isBusy ? found.map((one) => ({ ...one, is_affordable: true })) : found;
    },
    enabled,
    placeholderData: (previous, of) => (of?.queryKey[2] === partId ? previous : undefined),
    ...retry,
  });
  const { data: walls } = useQuery({
    queryKey: ["walls", instanceId, partId],
    queryFn: ({ signal }) => (partId ? api.measureWalls(partId, signal) : null),
    enabled,
    staleTime: Infinity, // it only depends on the part
    ...retry,
  });
  const chosen = qualities?.find((one) => one.quality === quality);
  const thinness = useMemo(
    () => (qualities && chosen && study ? findThinness(chosen, qualities, walls ?? undefined, study) : null),
    [qualities, chosen, study, walls],
  );
  return { qualities, chosen, thinness };
}
