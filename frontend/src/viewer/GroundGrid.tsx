import { Grid, Line } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Material, Mesh, PerspectiveCamera } from "three";

import type { Language } from "@/i18n";

import { Label } from "./Label";
import { graduations, type GridPlacement } from "./navigation";
import type { ThemeColors } from "./themeColors";

type LinePoints = [number, number, number][];

const LABEL_HEIGHT_PX = 15;

/** The grid must not hide the numbers that cross it. Its material takes no option for this. */
function letThrough(grid: Mesh | null) {
  if (grid) (grid.material as Material).depthWrite = false;
}

interface GroundGridProps {
  placement: GridPlacement;
  colors: ThemeColors;
}

/** Ground grid in the XY plane, graduated in mm. Its spacing follows the zoom. */
export const GroundGrid = memo(function GroundGrid({ placement, colors }: GroundGridProps) {
  const { minor, major, x, y } = placement;
  const language = useTranslation().i18n.language as Language;
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const viewHeight = useThree((state) => state.size.height);
  const height = (LABEL_HEIGHT_PX / viewHeight) * 2 * Math.tan((camera.fov * Math.PI) / 360);
  const label = { color: colors.muted, height, fixedSize: true, solid: true };
  const xs = graduations(x, major, language);
  const ys = graduations(y, major, language);
  // With other points, even the same, drei prepares a line again for the graphics card: a third of an image.
  const [alongX, alongY] = useMemo((): [LinePoints, LinePoints] => {
    const lift = minor * 0.02; // just above the grid, or both would flicker
    return [
      [[0, 0, lift], [major * 8, 0, lift]],
      [[0, 0, lift], [0, major * 8, lift]],
    ];
  }, [minor, major]);
  return (
    <group>
      <Grid
        rotation-x={Math.PI / 2}
        ref={letThrough}
        renderOrder={-1} // before a transparent part, whatever the point of view
        infiniteGrid
        cellSize={minor}
        sectionSize={major}
        cellThickness={0.6}
        sectionThickness={1}
        cellColor={colors.grid}
        sectionColor={colors["grid-major"]}
        fadeDistance={major * 40}
        fadeStrength={1.5}
      />
      <Line points={alongX} color={colors["axis-x"]} lineWidth={1.8} />
      <Line points={alongY} color={colors["axis-y"]} lineWidth={1.8} />
      {xs.map(({ value, text }) => (
        <Label key={`x${value}`} text={text} position={[value, -minor * 0.8, 0]} {...label} />
      ))}
      {ys.map(({ value, text }) => (
        <Label key={`y${value}`} text={text} position={[-minor * 0.8, value, 0]} {...label} />
      ))}
      <Label text="0" position={[-minor * 0.7, -minor * 0.7, 0]} {...label} />
    </group>
  );
});
