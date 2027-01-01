import { useCallback, useMemo } from "react";
import type { Ray } from "three";

import { useAnalysisStore, useProbeOf } from "@/lib/analysis/analysisStore";
import { type Place, placeOf, type ProbedValues, spotAt, spotSeen, valuesAt } from "@/lib/analysis/probe";
import type { Surface } from "@/lib/analysis/surfaceFile";
import type { ShownAnalysis } from "@/lib/analysis/useAnalyses";
import type { Part } from "@/lib/api/client";
import { keptStretch, useClippingPlane } from "@/viewer/section";

interface Reading {
  /** Relative to the origin of the mesh, as in the file of values. */
  place: Place;
  values: ProbedValues;
}

interface ProbeTool {
  /** What a click does, while the probe is on. */
  onAim: ((sight: Ray) => void) | undefined;
  /** At the chosen point, for the load case that is shown. */
  reading: Reading | null;
}

/** Read the values where the user clicks. Everything is already in the page. */
export function useProbe(part: Part | null, shown: ShownAnalysis | null, surface: Surface | null | undefined): ProbeTool {
  const probe = useProbeOf(part?.id);
  const radius = part ? Math.hypot(...part.size_mm) / 2 : 0;
  const plane = useClippingPlane(part?.id ?? "", radius);
  const origin = part?.origin_mm;

  const aim = useCallback(
    (sight: Ray) => {
      if (!surface || !origin) return;
      const stretch = plane ? keptStretch(sight, plane, 0, Infinity) : ([0, Infinity] as const);
      const { x, y, z } = sight.origin;
      const from = [x - origin[0], y - origin[1], z - origin[2]] as const;
      const spot = stretch && spotSeen(surface, from, sight.direction.toArray(), stretch);
      useAnalysisStore.getState().read(spot && placeOf(surface, spot));
    },
    [surface, origin, plane],
  );

  const place = probe?.place;
  const reach = shown?.analysis.cell_size_mm;
  const spot = useMemo(
    () => (surface && place && reach ? spotAt(surface, place, reach) : null),
    [surface, place, reach],
  );
  const caseIndex = shown?.caseIndex;
  const reading = useMemo(() => {
    const one = caseIndex === undefined ? undefined : surface?.cases[caseIndex];
    return surface && spot && one ? { place: placeOf(surface, spot), values: valuesAt(surface, one, spot) } : null;
  }, [surface, spot, caseIndex]);
  return { onAim: probe && surface ? aim : undefined, reading };
}
