import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";

import { amountAt } from "@/lib/analysis/deformation";
import type { ValueGeometry } from "@/viewer/valueGeometry";

interface MotionProps {
  geometry: ValueGeometry;
  /** 0 for the original shape. */
  factor: number;
  isMoving: boolean;
}

/** Order within an image: the part, the marks that follow it, then their texts, which drei places at 0. */
const MOTION = -2;
export const AFTER_MOTION = -1;

/** Bends the part, or makes it go back and forth. */
export function Motion({ geometry, factor, isMoving }: MotionProps) {
  const invalidate = useThree((state) => state.invalidate);
  const start = useRef<number | null>(null);
  useLayoutEffect(() => {
    start.current = null;
  }, [isMoving]);
  useLayoutEffect(() => invalidate(), [geometry, factor, isMoving, invalidate]);
  useFrame(() => {
    const now = performance.now();
    start.current ??= now;
    geometry.bendBy(isMoving ? amountAt(factor, now - start.current) : factor);
    if (isMoving) invalidate();
  }, MOTION);
  return null;
}
