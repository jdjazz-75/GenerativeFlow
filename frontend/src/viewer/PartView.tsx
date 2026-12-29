import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, type DirectionalLight, DoubleSide, FrontSide, Sphere, Vector3 } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";

import { CLICK_TOLERANCE_PX } from "./navigation";
import { usePick } from "./pickStore";
import { rangeOfTriangle } from "./ranges";
import type { ThemeColors } from "./themeColors";
import type { ShownPart } from "./useShownPart";
import { useViewer } from "./viewerStore";

/** The imported part, or the solids to choose from. */
export function PartView({ part, colors }: { part: ShownPart; colors: ThemeColors }) {
  const { geometry, origin, isChoice } = part;
  const invalidate = useThree((state) => state.invalidate);
  const displayMode = useViewer((state) => state.displayMode);
  const hovered = usePick((state) => state.hovered);
  const selected = usePick((state) => state.selected);
  const palette = useMemo(
    () => ({
      matter: new Color(colors.matter),
      hovered: new Color(colors["matter-hover"]),
      selected: new Color(colors.accent),
    }),
    [colors],
  );

  useFraming(part);
  useEffect(() => () => usePick.getState().reset(), [part.id]);
  useLayoutEffect(() => {
    geometry.paint((range) => {
      if (range === selected) return palette.selected;
      return range === hovered ? palette.hovered : palette.matter;
    });
    invalidate();
  }, [geometry, palette, hovered, selected, invalidate]);

  const rangeUnderMouse = ({ faceIndex }: ThreeEvent<MouseEvent>) =>
    typeof faceIndex === "number" ? rangeOfTriangle(geometry.ranges, faceIndex) : null;
  const picking = {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      // During a navigation gesture, the part passes under the mouse.
      usePick.getState().hover(event.buttons === 0 ? rangeUnderMouse(event) : null);
    },
    onPointerOut: () => usePick.getState().hover(null),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      if (event.delta > CLICK_TOLERANCE_PX || useViewer.getState().mode !== "select") return;
      usePick.getState().select(rangeUnderMouse(event));
    },
  };
  const transparent = displayMode === "transparent";
  return (
    <>
      <group position={origin}>
        <mesh geometry={geometry.surface} raycast={acceleratedRaycast} {...(isChoice ? picking : {})}>
          <meshStandardMaterial
            key={displayMode} // three.js compiles some of these settings into the material
            vertexColors
            roughness={0.75}
            metalness={0}
            transparent={transparent}
            opacity={transparent ? 0.35 : 1}
            depthWrite={!transparent}
            side={transparent ? DoubleSide : FrontSide}
            polygonOffset // leaves room for the edges, which lie exactly on the surface
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
        {displayMode !== "shaded" && (
          <lineSegments geometry={geometry.edges} raycast={ignorePointer}>
            <lineBasicMaterial color={colors.edge} toneMapped={false} />
          </lineSegments>
        )}
      </group>
      {/* Outside the group: a light shines towards the origin of the world, not of the part. */}
      <Headlight />
    </>
  );
}

/** Frame each new content, without changing the orientation. */
function useFraming({ geometry, origin }: ShownPart) {
  const controller = useViewer((state) => state.controller);
  useEffect(() => {
    if (!controller) return;
    const { center, radius } = geometry.sphere;
    controller.setContent(new Sphere(center.clone().add(new Vector3(...origin)), radius));
    controller.fit();
    return () => controller.setContent(null);
  }, [controller, geometry, origin]);
}

const LIGHT_FROM = new Vector3(-0.4, 0.5, 1);

/** Light held next to the camera, so that no visible face is ever black. */
function Headlight() {
  const light = useRef<DirectionalLight>(null);
  useFrame(({ camera }) => {
    light.current?.position.copy(LIGHT_FROM).applyQuaternion(camera.quaternion);
  });
  return (
    <>
      <ambientLight intensity={1.3} />
      <directionalLight ref={light} intensity={2.4} />
    </>
  );
}

function ignorePointer() {
  // Edges are only drawn: the surface behind them receives the mouse.
}
