import { Ban } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { BoxGeometry, CylinderGeometry, DoubleSide, EdgesGeometry, type Plane } from "three";

import type { Obstacle, Part } from "@/lib/api/client";
import { type Space, spaceOf } from "@/lib/study/obstacles";
import { useStudyStore } from "@/lib/study/studyStore";
import { Mark } from "@/viewer/Mark";
import { useClippingPlane } from "@/viewer/section";
import { useThemeColors } from "@/viewer/themeColors";

import { middleOf, sizeOf, turnOf } from "./pose";

/** Of size 1, and never freed: only their scale changes, while a handle is dragged for example. */
const SURFACES = { box: new BoxGeometry(), cylinder: new CylinderGeometry(0.5, 0.5, 1, 64).rotateX(Math.PI / 2) };
/** Without the sides of the facets that make a cylinder round. */
const EDGE_ANGLE = 30;
const EDGES = {
  box: new EdgesGeometry(SURFACES.box, EDGE_ANGLE),
  cylinder: new EdgesGeometry(SURFACES.cylinder, EDGE_ANGLE),
};

/**
 * All of it faintly, even in the matter or behind it, then what is in front of the part. The one that is
 * written is paler: its handles must be seen through it.
 */
const PASSES = [
  { name: "ghost", surface: { usual: 0.12, selected: 0.18, written: 0.12 }, edges: 0.3, depthTest: false },
  { name: "clear", surface: { usual: 0.3, selected: 0.45, written: 0.12 }, edges: 1, depthTest: true },
];

interface ObstaclesProps {
  part: Part;
  obstacles: readonly Obstacle[];
  /** The one of the open tool. Its handles take the place of its symbol. */
  writtenId: string | null;
}

/** The spaces where no matter is allowed. */
export function Obstacles({ part, obstacles, writtenId }: ObstaclesProps) {
  const selectedId = useStudyStore((state) => state.selectedId);
  const plane = useClippingPlane(part.id, Math.hypot(...part.size_mm) / 2);
  return obstacles.map((obstacle) => (
    <ObstacleSpace
      key={obstacle.id}
      part={part}
      obstacle={obstacle}
      plane={plane}
      state={obstacle.id === writtenId ? "written" : obstacle.id === selectedId ? "selected" : "usual"}
    />
  ));
}

interface Look {
  plane: Plane | null;
  state: "usual" | "selected" | "written";
}

interface ObstacleSpaceProps extends Look {
  part: Part;
  obstacle: Obstacle;
}

const ObstacleSpace = memo(function ObstacleSpace({ part, obstacle, plane, state }: ObstacleSpaceProps) {
  const space = spaceOf(part, obstacle);
  return (
    space && (
      <>
        <Shape space={space} plane={plane} state={state} />
        {state !== "written" && <Symbol space={space} number={obstacle.number} />}
      </>
    )
  );
});

function Shape({ space, plane, state }: Look & { space: Space }) {
  const { obstacle: color } = useThemeColors();
  const clippingPlanes = plane && [plane];
  return (
    <group position={[...middleOf(space)]} quaternion={turnOf(space)} scale={sizeOf(space)}>
      {PASSES.map(({ name, surface, edges, depthTest }) => {
        const common = { color, transparent: true, depthTest, depthWrite: false, toneMapped: false, clippingPlanes };
        return (
          <group key={name}>
            <mesh geometry={SURFACES[space.shape]} raycast={ignorePointer} renderOrder={4}>
              <meshBasicMaterial {...common} opacity={surface[state]} side={DoubleSide} />
            </mesh>
            <lineSegments geometry={EDGES[space.shape]} raycast={ignorePointer} renderOrder={4}>
              <lineBasicMaterial {...common} opacity={edges} />
            </lineSegments>
          </group>
        );
      })}
    </group>
  );
}

function Symbol({ space, number }: { space: Space; number: number }) {
  const { t } = useTranslation();
  const name = `${t("study.names.obstacle", { number })} · ${t(`study.obstacle.shapes.${space.shape}`)}`;
  return (
    <Mark at={middleOf(space)}>
      <span
        role="img"
        aria-label={name}
        className="flex size-5 items-center justify-center rounded-full bg-obstacle text-white shadow"
      >
        <Ban size={12} strokeWidth={2.5} aria-hidden />
      </span>
    </Mark>
  );
}

function ignorePointer() {
  // It is only drawn: the face behind it receives the mouse.
}
