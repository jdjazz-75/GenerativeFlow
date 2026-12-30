import type { ThreeEvent } from "@react-three/fiber";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { CubeMaterial } from "./CubeMaterial";
import { CUBE_SIZE, cubeGeometry, cubeZone, FACE_ZONE } from "./cubeShape";
import type { Direction } from "./navigation";
import { textTexture } from "./textTexture";
import type { ThemeColors } from "./themeColors";

const GEOMETRY = cubeGeometry();
const TEXT_HEIGHT = 16;
const TEXT_WIDTH = 2 * FACE_ZONE;
const TEXT_OFFSET = CUBE_SIZE / 2 + 0.2;

/** Rotation that lays a text flat on each face, readable when Z is up. */
const FACES = [
  { key: "top", position: [0, 0, 1], rotation: [0, 0, 0] },
  { key: "bottom", position: [0, 0, -1], rotation: [Math.PI, 0, 0] },
  { key: "front", position: [0, -1, 0], rotation: [Math.PI / 2, 0, 0] },
  { key: "back", position: [0, 1, 0], rotation: [Math.PI / 2, Math.PI, 0] },
  { key: "right", position: [1, 0, 0], rotation: [Math.PI / 2, Math.PI / 2, 0] },
  { key: "left", position: [-1, 0, 0], rotation: [Math.PI / 2, -Math.PI / 2, 0] },
] as const;

interface ViewCubeProps {
  colors: ThemeColors;
  /** The left button went down on a face, an edge or a corner of the cube. */
  onPress: (event: PointerEvent, direction: Direction) => void;
}

/** Playing die with 26 zones to click: faces, edges and corners. It is also a handle that turns the view. */
export function ViewCube({ colors, onPress }: ViewCubeProps) {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<Direction | null>(null);

  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    // During a drag, the zones pass under the mouse.
    const next = event.buttons === 0 ? zoneUnderMouse(event) : null;
    setHovered((previous) => (previous?.join() === next?.join() ? previous : next));
  };
  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (event.button === 0) onPress(event.nativeEvent, zoneUnderMouse(event));
  };
  return (
    <group>
      <mesh
        geometry={GEOMETRY}
        onPointerMove={onPointerMove}
        onPointerOut={() => setHovered(null)}
        onPointerDown={onPointerDown}
        onClick={(event) => event.stopPropagation()} // the part may be behind
      >
        <CubeMaterial colors={colors} hovered={hovered} />
      </mesh>
      {FACES.map(({ key, position, rotation }) => {
        const { texture, ratio } = textTexture(t(`viewer.faces.${key}`), colors.ink, 500);
        const height = Math.min(TEXT_HEIGHT, TEXT_WIDTH / ratio);
        return (
          <mesh
            key={key}
            position={[position[0] * TEXT_OFFSET, position[1] * TEXT_OFFSET, position[2] * TEXT_OFFSET]}
            rotation={[...rotation]}
            raycast={ignorePointer}
          >
            <planeGeometry args={[height * ratio, height]} />
            <meshBasicMaterial map={texture} transparent toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}

const zoneUnderMouse = (event: ThreeEvent<PointerEvent>) =>
  cubeZone(event.eventObject.worldToLocal(event.point.clone()));

function ignorePointer() {
  // The cube, behind the texts, receives the mouse.
}
