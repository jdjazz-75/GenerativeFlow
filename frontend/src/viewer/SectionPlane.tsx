import { useMemo } from "react";
import {
  AlwaysStencilFunc,
  BackSide,
  DecrementWrapStencilOp,
  DoubleSide,
  FrontSide,
  IncrementWrapStencilOp,
  NotEqualStencilFunc,
  type Plane,
  Quaternion,
  Vector3,
} from "three";

import type { ShownPart } from "./useShownPart";

/** Backs of faces count for one, fronts for minus one: what is left is the matter that the plane goes through. */
const COUNTS = [
  { side: BackSide, operation: IncrementWrapStencilOp },
  { side: FrontSide, operation: DecrementWrapStencilOp },
];

const PLANE_FRONT = new Vector3(0, 0, 1);

interface SectionPlaneProps {
  part: ShownPart;
  plane: Plane;
  color: string;
  /** The cut matter is then visible through the part. */
  transparent: boolean;
}

/** The matter cut by the section plane, filled with a plain colour. The mesh of the part must be closed. */
export function SectionPlane({ part: { geometry, origin }, plane, color, transparent }: SectionPlaneProps) {
  const { center, radius } = geometry.sphere;
  const place = useMemo(() => {
    const middle = center.clone().add(new Vector3(...origin));
    return {
      position: plane.projectPoint(middle, new Vector3()),
      quaternion: new Quaternion().setFromUnitVectors(PLANE_FRONT, plane.normal.clone().negate()),
    };
  }, [center, origin, plane]);
  return (
    <>
      <group position={origin}>
        {COUNTS.map(({ side, operation }) => (
          <mesh key={side} geometry={geometry.surface}>
            <meshBasicMaterial
              side={side}
              clippingPlanes={[plane]}
              colorWrite={false}
              depthWrite={false}
              depthTest={false}
              stencilWrite
              stencilFunc={AlwaysStencilFunc}
              stencilZPass={operation}
            />
          </mesh>
        ))}
      </group>
      <mesh {...place} renderOrder={1} /* after the counts */>
        <planeGeometry args={[2 * radius, 2 * radius]} />
        <meshBasicMaterial
          color={color}
          side={transparent ? DoubleSide : FrontSide}
          toneMapped={false}
          stencilWrite
          stencilFunc={NotEqualStencilFunc}
          stencilRef={0}
        />
      </mesh>
    </>
  );
}
