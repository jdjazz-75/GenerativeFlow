import { useMemo } from "react";

import type { Part } from "@/lib/api/client";

import { useAnalysisStore } from "./analysisStore";
import { type Factors, factorsOf } from "./deformation";
import type { ShownAnalysis } from "./useAnalyses";

interface ShownDeformation {
  factor: number;
  /** Null when nothing moves. */
  factors: Factors | null;
  isMoving: boolean;
}

/** How the part is bent for the load case that is shown. Null when it is not. */
export function useDeformation(part: Part | null, shown: ShownAnalysis | null): ShownDeformation | null {
  const deformation = useAnalysisStore((state) => (state.deformation?.partId === part?.id ? state.deformation : null));
  const maxMm = shown?.result.max_displacement_mm;
  const size = part ? Math.max(...part.size_mm) : 0;
  const factors = useMemo(() => (maxMm === undefined ? null : factorsOf(maxMm, size)), [maxMm, size]);
  return useMemo(() => {
    if (!deformation || maxMm === undefined) return null;
    const { factor, isMoving } = deformation;
    if (!factors) return { factor: 1, factors, isMoving: false };
    return { factor: factor === null ? factors.first : factors.nearest(factor), factors, isMoving };
  }, [deformation, maxMm, factors]);
}
