import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, type DirectionalLight, DoubleSide, FrontSide, Sphere, Vector3 } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";

import { afterClick, type Faces, wholeItem } from "@/lib/model/selection";

import { CLICK_TOLERANCE_PX } from "./navigation";
import { useHovered, usePick, useSelected } from "./pickStore";
import { rangeOfTriangle } from "./ranges";
import type { ThemeColors } from "./themeColors";
import type { ShownPart } from "./useShownPart";
import { useViewer } from "./viewerStore";

/** The imported part, or the solids to choose from. */
export function PartView({ part, colors }: { part: ShownPart; colors: ThemeColors }) {
  const { id, geometry, origin, isChoice, holes } = part;
  const invalidate = useThree((state) => state.invalidate);
  const displayMode = useViewer((state) => state.displayMode);
  const hovered = useHovered(id);
  const selected = useSelected(id);
  const palette = useMemo(() => {
    const under = new Color(colors["matter-hover"]);
    const chosen = new Color(colors.accent);
    return { matter: new Color(colors.matter), under, chosen, both: chosen.clone().lerp(under, 0.4) };
  }, [colors]);

  useFraming(part);
  useLayoutEffect(() => {
    const [under, chosen] = [new Set(hovered), new Set(selected)];
    geometry.paint((range) => {
      if (chosen.has(range)) return under.has(range) ? palette.both : palette.chosen;
      return under.has(range) ? palette.under : palette.matter;
    });
    invalidate();
  }, [geometry, palette, hovered, selected, invalidate]);

  /** The face, hole or solid under the mouse. */
  const itemUnderMouse = ({ faceIndex }: ThreeEvent<MouseEvent>): Faces => {
    const range = typeof faceIndex === "number" ? rangeOfTriangle(geometry.ranges, faceIndex) : null;
    return range === null ? [] : wholeItem(holes, range);
  };
  const isSelecting = () => useViewer.getState().mode === "select";
  const picking = {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      // During a navigation gesture, the part passes under the mouse.
      usePick.getState().hover(id, event.buttons === 0 && isSelecting() ? itemUnderMouse(event) : []);
    },
    onPointerOut: () => usePick.getState().hover(id, []),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      if (event.delta > CLICK_TOLERANCE_PX || !isSelecting()) return;
      usePick.getState().select(id, afterClick(selected, itemUnderMouse(event), event.ctrlKey && !isChoice));
    },
  };
  const transparent = displayMode === "transparent";
  return (
    <>
      <group position={origin}>
        <mesh geometry={geometry.surface} raycast={acceleratedRaycast} {...picking}>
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
