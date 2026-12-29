import type { ThreeEvent } from "@react-three/fiber";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BoxGeometry, EdgesGeometry } from "three";

import { CUBE_SIZE as SIZE, type Direction, VIEW_DIRECTIONS } from "./navigation";
import { textTexture } from "./textTexture";
import type { ThemeColors } from "./themeColors";

const BORDER = 0.2 * SIZE;
const MIDDLE = SIZE - 2 * BORDER;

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
  /** The left button went down on a part of the cube. */
  onPress: (event: PointerEvent, direction: Direction) => void;
}

/** Cube of 26 parts to click, faces, edges and corners. It is also a handle that turns the view. */
export function ViewCube({ colors, onPress }: ViewCubeProps) {
  const { t } = useTranslation();
  const outline = useMemo(() => new EdgesGeometry(new BoxGeometry(SIZE, SIZE, SIZE)), []);
  return (
    <group>
      {VIEW_DIRECTIONS.map((direction) => (
        <CubePart key={direction.join()} direction={direction} colors={colors} onPress={onPress} />
      ))}
      <lineSegments geometry={outline}>
        <lineBasicMaterial color={colors["grid-major"]} toneMapped={false} />
      </lineSegments>
      {FACES.map(({ key, position, rotation }) => {
        const { texture, ratio } = textTexture(t(`viewer.faces.${key}`), colors.ink);
        const height = Math.min(17, (SIZE * 0.88) / ratio);
        const offset = SIZE / 2 + 0.4;
        return (
          <mesh
            key={key}
            position={[position[0] * offset, position[1] * offset, position[2] * offset]}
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

function ignorePointer() {
  // The parts of the cube, behind the texts, receive the mouse.
}

function CubePart({ direction, colors, onPress }: ViewCubeProps & { direction: Direction }) {
  const [hovered, setHovered] = useState(false);
  const size = direction.map((value) => (value === 0 ? MIDDLE : BORDER)) as [number, number, number];
  const position = direction.map((value) => (value * (SIZE - BORDER)) / 2) as [number, number, number];
  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setHovered(event.buttons === 0); // during a drag, the parts pass under the mouse
  };
  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (event.button === 0) onPress(event.nativeEvent, direction);
  };
  return (
    <mesh
      position={position}
      onPointerMove={onPointerMove}
      onPointerOut={() => setHovered(false)}
      onPointerDown={onPointerDown}
    >
      <boxGeometry args={size} />
      <meshBasicMaterial color={hovered ? colors.accent : colors.surface} toneMapped={false} />
    </mesh>
  );
}
