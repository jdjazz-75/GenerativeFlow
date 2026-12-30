import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, type DirectionalLight, DoubleSide, FrontSide, Sphere, Vector3 } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";

import { afterClick, type Faces, wholeItem } from "@/lib/model/selection";

import { CLICK_TOLERANCE_PX } from "./navigation";
import { useHovered, usePick, useSelected } from "./pickStore";
import { rangeOfTriangle } from "./ranges";
import { clippingPlane, sectionRaycast, useSectionOf } from "./section";
import { SectionPlane } from "./SectionPlane";
import type { ThemeColors } from "./themeColors";
import type { ShownPart } from "./useShownPart";
import { useViewer } from "./viewerStore";

/** Compared with the part. Ten times less is lost in single precision; ten times more opens a hole that is only touched. */
const SECTION_MARGIN = 1e-5;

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
  const section = useSectionOf(id);
  const plane = useMemo(
    () => section && clippingPlane(section, SECTION_MARGIN * geometry.sphere.radius),
    [section, geometry],
  );
  const raycast = useMemo(() => (plane ? sectionRaycast(plane) : acceleratedRaycast), [plane]);
  const clippingPlanes = plane && [plane];

  useFraming(part);
  useLayoutEffect(() => {
    const [under, chosen] = [new Set(hovered), new Set(selected)];
    geometry.paint((range) => {
      if (chosen.has(range)) return under.has(range) ? palette.both : palette.chosen;
      return under.has(range) ? palette.under : palette.matter;
    });
    invalidate();
  }, [geometry, palette, hovered, selected, invalidate]);

  /** The face, hole or solid under the mouse. Nothing on the matter cut by the section plane. */
  const itemUnderMouse = ({ faceIndex }: ThreeEvent<MouseEvent>): Faces => {
    const range = typeof faceIndex === "number" ? rangeOfTriangle(geometry.ranges, faceIndex) : null;
    return range === null ? [] : wholeItem(holes, range);
  };
  const isSelecting = () => useViewer.getState().mode === "select";
  /** Nothing either when the mouse has moved: it was not a click. */
  const clickedItem = (event: ThreeEvent<MouseEvent>): Faces =>
    event.delta <= CLICK_TOLERANCE_PX && isSelecting() ? itemUnderMouse(event) : [];
  const picking = {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      // During a navigation gesture, the part passes under the mouse.
      usePick.getState().hover(id, event.buttons === 0 && isSelecting() ? itemUnderMouse(event) : []);
    },
    onPointerOut: () => usePick.getState().hover(id, []),
    onClick: (event: ThreeEvent<MouseEvent>) => {
      const item = clickedItem(event);
      if (item.length > 0) usePick.getState().select(id, afterClick(selected, item, event.ctrlKey && !isChoice));
    },
    onContextMenu: (event: ThreeEvent<MouseEvent>) => {
      const item = clickedItem(event);
      if (isChoice || item.length === 0) return;
      const { select, openMenu } = usePick.getState();
      // As in Windows: the menu is about the selection, which is kept if the mouse is on it.
      if (!item.every((face) => selected.includes(face))) select(id, afterClick(selected, item, event.ctrlKey));
      openMenu({ x: event.clientX, y: event.clientY });
    },
  };
  const transparent = displayMode === "transparent";
  return (
    <>
      <group position={origin}>
        <mesh geometry={geometry.surface} raycast={raycast} {...picking}>
          <meshStandardMaterial
            key={`${displayMode} ${plane !== null}`} // three.js compiles some of these settings into the material
            vertexColors
            roughness={0.75}
            metalness={0}
            transparent={transparent}
            opacity={transparent ? 0.35 : 1}
            depthWrite={!transparent}
            side={transparent || plane ? DoubleSide : FrontSide}
            clippingPlanes={clippingPlanes}
            polygonOffset={!transparent} // leaves room for the edges, which lie exactly on the surface
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
        {displayMode !== "shaded" && (
          <lineSegments geometry={geometry.edges} raycast={ignorePointer}>
            <lineBasicMaterial color={colors.edge} toneMapped={false} clippingPlanes={clippingPlanes} />
          </lineSegments>
        )}
      </group>
      {plane && <SectionPlane part={part} plane={plane} color={colors.cut} transparent={transparent} />}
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
