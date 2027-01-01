import { useEffect, useMemo } from "react";
import {
  AlwaysStencilFunc,
  BackSide,
  type BufferGeometry,
  DecrementWrapStencilOp,
  DoubleSide,
  FrontSide,
  IncrementWrapStencilOp,
  NotEqualStencilFunc,
  type Plane,
  Quaternion,
  Vector3,
  type WebGLRenderer,
} from "three";

import { hatchTexture } from "./hatch";

/** Backs of faces count for one, fronts for minus one: what is left is the matter that the plane goes through. */
const COUNTS = [
  { side: BackSide, operation: IncrementWrapStencilOp },
  { side: FrontSide, operation: DecrementWrapStencilOp },
];

/** Across twice the radius of the part. */
const HATCHES = 40;

const PLANE_FRONT = new Vector3(0, 0, 1);

interface SectionPlaneProps {
  surface: BufferGeometry;
  origin: [number, number, number];
  /** Of the whole part, whose middle is at its origin. */
  radius: number;
  plane: Plane;
  color: string;
  /** Hatched with this colour, where a plain one could be taken for a value. */
  lineColor?: string | undefined;
  /** For a transparent part: the cut matter is seen through it. */
  isVisibleFromBehind?: boolean;
  /** For something inside the part: it lets the cut of the part show through. */
  isOver?: boolean;
}

/** The matter cut by the section plane, filled with a plain colour. The surface must be closed. */
export function SectionPlane(props: SectionPlaneProps) {
  const { surface, origin, radius, plane, color, lineColor, isVisibleFromBehind = false, isOver = false } = props;
  const place = useMemo(
    () => ({
      position: plane.projectPoint(new Vector3(...origin), new Vector3()),
      quaternion: new Quaternion().setFromUnitVectors(PLANE_FRONT, plane.normal.clone().negate()),
    }),
    [origin, plane],
  );
  const hatch = useMemo(() => (lineColor ? hatchTexture(color, lineColor, HATCHES) : null), [color, lineColor]);
  useEffect(() => () => hatch?.dispose(), [hatch]);
  // One after the other: the counts of the part, its cut, then those of what is inside it.
  const order = isOver ? 2 : 0;
  return (
    <>
      <group position={origin}>
        {COUNTS.map(({ side, operation }, index) => (
          <mesh
            key={side}
            geometry={surface}
            renderOrder={order}
            {...(index === 0 ? { onBeforeRender: forgetCounts } : {})}
          >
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
      <mesh {...place} renderOrder={order + 1}>
        <planeGeometry args={[2 * radius, 2 * radius]} />
        <meshBasicMaterial
          key={hatch ? "hatched" : "plain"} // three.js compiles the picture into the material
          color={hatch ? "white" : color}
          map={hatch}
          side={isVisibleFromBehind ? DoubleSide : FrontSide}
          toneMapped={false}
          transparent={isOver}
          opacity={isOver ? 0.6 : 1}
          depthTest={!isOver} // it lies exactly on the cut of the part
          depthWrite={!isOver}
          stencilWrite
          stencilFunc={NotEqualStencilFunc}
          stencilRef={0}
        />
      </mesh>
    </>
  );
}

const forgetCounts = (renderer: WebGLRenderer) => renderer.clearStencil();
