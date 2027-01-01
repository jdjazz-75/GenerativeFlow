import { Html } from "@react-three/drei";
import type { ReactNode } from "react";

import type { Vector } from "@/lib/study/direction";

/** Something of the page, laid on a point of the 3D view. It lets the mouse through. */
export function Mark({ at, children }: { at: Vector; children: ReactNode }) {
  return (
    <Html center position={[...at]} zIndexRange={[0, 0]} pointerEvents="none" className="pointer-events-none">
      {children}
    </Html>
  );
}
