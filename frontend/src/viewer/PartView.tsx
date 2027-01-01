import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, type DirectionalLight, DoubleSide, FrontSide, Sphere, Vector3 } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";

import { afterClick, type Faces, wholeItem } from "@/lib/model/selection";

import { HEADLIGHT } from "./light";
import { CLICK_TOLERANCE_PX } from "./navigation";
import { useHovered, usePick, useSelected } from "./pickStore";
import { rangeOfTriangle } from "./ranges";
import { sectionRaycast, useClippingPlane } from "./section";
import { SectionPlane } from "./SectionPlane";
import type { ThemeColors } from "./themeColors";
import type { ShownPart } from "./useShownPart";
import { bentBy } from "./valueGeometry";
import { type ShownValues, ValueSurface } from "./ValueSurface";
import { isPicking, useViewer } from "./viewerStore";

interface PartViewProps {
  part: ShownPart;
  colors: ThemeColors;
  /** Colours of some faces, instead of the one of the matter. */
  tints?: ReadonlyMap<number, "support"> | undefined;
  /** What was computed on the part, shown in place of its matter. */
  values?: ShownValues | null | undefined;
  /** The mouse goes through, and the selection is not drawn. */
  isInert?: boolean | undefined;
}

/** The imported part, or the solids to choose from. */
export const PartView = memo(function PartView(props: PartViewProps) {
  const { part, colors, tints, values, isInert = false } = props;
  const { id, geometry, origin, isChoice, holes } = part;
  const invalidate = useThree((state) => state.invalidate);
  const displayMode = useViewer((state) => state.displayMode);
  const pickedId = isInert ? "" : id;
  const hovered = useHovered(pickedId);
  const selected = useSelected(pickedId);
  const palette = useMemo(() => {
    const under = new Color(colors["matter-hover"]);
    const chosen = new Color(colors.accent);
    const tinted = { support: new Color(colors.support) };
    const tintedUnder = { support: tinted.support.clone().lerp(under, 0.5) };
    return { matter: new Color(colors.matter), under, chosen, both: chosen.clone().lerp(under, 0.4), tinted, tintedUnder };
  }, [colors]);
  const plane = useClippingPlane(id, geometry.sphere.radius);
  const raycast = useMemo(() => {
    if (isInert) return ignorePointer;
    return plane ? sectionRaycast(plane) : acceleratedRaycast;
  }, [isInert, plane]);
  const clippingPlanes = plane && [plane];

  const colorOf = useMemo(() => {
    const [under, chosen] = [new Set(hovered), new Set(selected)];
    return (range: number) => {
      if (chosen.has(range)) return under.has(range) ? palette.both : palette.chosen;
      const tint = tints?.get(range);
      if (tint) return under.has(range) ? palette.tintedUnder[tint] : palette.tinted[tint];
      return under.has(range) ? palette.under : palette.matter;
    };
  }, [palette, hovered, selected, tints]);

  useFraming(part);
  useLayoutEffect(() => {
    geometry.paint(colorOf);
    invalidate();
  }, [geometry, colorOf, invalidate]);
  // What the step draws over the part must not hide the colour of a face.
  const colored = useMemo(() => {
    const faces = tints ? [...new Set([...tints.keys(), ...selected, ...hovered])] : [];
    return faces.length > 0 ? geometry.copyOf(faces, colorOf) : null;
  }, [geometry, colorOf, tints, selected, hovered]);
  useEffect(() => () => colored?.dispose(), [colored]);

  /** The face, hole or solid under the mouse. Nothing on the matter cut by the section plane. */
  const itemUnderMouse = ({ faceIndex }: ThreeEvent<MouseEvent>): Faces => {
    const range = typeof faceIndex === "number" ? rangeOfTriangle(geometry.ranges, faceIndex) : null;
    return range === null ? [] : wholeItem(holes, range);
  };
  /** Nothing either when the mouse has moved: it was not a click. */
  const clickedItem = (event: ThreeEvent<MouseEvent>): Faces =>
    event.delta <= CLICK_TOLERANCE_PX && isPicking() ? itemUnderMouse(event) : [];
  const picking = {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      // During a navigation gesture, the part passes under the mouse.
      usePick.getState().hover(id, event.buttons === 0 && isPicking() ? itemUnderMouse(event) : []);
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
  const drawn = values?.geometry ?? geometry;
  const bend = values?.geometry.bend;
  return (
    <>
      <group position={origin}>
        {values ? (
          <ValueSurface shown={values} colors={colors} plane={plane} isTransparent={transparent} />
        ) : (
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
        )}
        {colored && (
          <mesh geometry={colored} raycast={ignorePointer} renderOrder={2} /* after the drawings of the step */>
            <meshStandardMaterial
              vertexColors
              roughness={0.75}
              transparent
              opacity={transparent ? 0.5 : 1}
              depthWrite={false}
              clippingPlanes={clippingPlanes}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        )}
        {displayMode !== "shaded" && (
          <lineSegments geometry={drawn.edges} raycast={ignorePointer} frustumCulled={!bend}>
            <lineBasicMaterial
              key={drawn.edges.uuid} // three.js compiles the bend into the material
              {...(bend && bentBy(bend))}
              color={colors.edge}
              toneMapped={false}
              clippingPlanes={clippingPlanes}
            />
          </lineSegments>
        )}
      </group>
      {plane && (
        <SectionPlane
          surface={drawn.surface}
          origin={origin}
          radius={geometry.sphere.radius}
          plane={plane}
          color={values ? colors.hatch : colors.cut}
          lineColor={values ? colors["hatch-line"] : undefined}
          bend={bend}
          reach={values?.reach}
          isVisibleFromBehind={transparent}
        />
      )}
      {/* Outside the group: a light shines towards the origin of the world, not of the part. */}
      <Headlight />
    </>
  );
});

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

/** It follows the camera. */
function Headlight() {
  const light = useRef<DirectionalLight>(null);
  useFrame(({ camera }) => {
    light.current?.position.set(...HEADLIGHT.from).applyQuaternion(camera.quaternion);
  });
  return (
    <>
      <ambientLight intensity={HEADLIGHT.ambient} />
      <directionalLight ref={light} intensity={HEADLIGHT.direct} />
    </>
  );
}

function ignorePointer() {
  // They are only drawn: the surface of the part receives the mouse.
}
