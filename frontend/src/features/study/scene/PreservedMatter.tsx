import type { BufferGeometry } from "three";

import type { Part } from "@/lib/api/client";
import { useClippingPlane } from "@/viewer/section";
import { SectionPlane } from "@/viewer/SectionPlane";
import { useThemeColors } from "@/viewer/themeColors";

/**
 * Where it reaches the surface of the part, it is drawn over it. The rest is inside: it is seen through
 * the part, more faintly.
 */
const PASSES = {
  surface: { opacity: 0.45, depthTest: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 },
  ghost: { opacity: 0.2, depthTest: false },
};

interface PreservedMatterProps {
  part: Part;
  surface: BufferGeometry;
}

/** The matter that will stay, at its real thickness. */
export function PreservedMatter({ part, surface }: PreservedMatterProps) {
  const { preserved: color } = useThemeColors();
  const radius = Math.hypot(...part.size_mm) / 2;
  const plane = useClippingPlane(part.id, radius);
  return (
    <>
      <group position={part.origin_mm}>
        {(["ghost", "surface"] as const).map((pass) => (
          <mesh key={pass} geometry={surface} raycast={ignorePointer} renderOrder={1}>
            <meshStandardMaterial
              color={color}
              roughness={0.75}
              transparent
              depthWrite={false}
              clippingPlanes={plane && [plane]}
              {...PASSES[pass]}
            />
          </mesh>
        ))}
      </group>
      {plane && <SectionPlane surface={surface} origin={part.origin_mm} radius={radius} plane={plane} color={color} isOver />}
    </>
  );
}

function ignorePointer() {
  // The matter is only drawn: the face around it receives the mouse.
}
