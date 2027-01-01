import { Hud, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { House } from "lucide-react";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Group, PerspectiveCamera, Ray } from "three";

import { IconButton } from "@/components/Button";

import { AxisTriad } from "./AxisTriad";
import { CameraController, type CameraView } from "./cameraController";
import { GroundGrid } from "./GroundGrid";
import { gridPlacement, isSamePlacement } from "./navigation";
import { NavigationBar } from "./NavigationBar";
import { PartView } from "./PartView";
import { usePick } from "./pickStore";
import { type ThemeColors, useThemeColors } from "./themeColors";
import { type ShownPart, useShownPart } from "./useShownPart";
import { useThumbnail } from "./useThumbnail";
import type { ShownValues } from "./ValueSurface";
import { ViewCube } from "./ViewCube";
import { isPicking, useViewer } from "./viewerStore";
import { isWebGlAvailable } from "./webgl";

const CUBE_MARGIN = 64;
const TRIAD_MARGIN = 56;
/** Both are for the section plane, and off by default. */
const GRAPHICS = { stencil: true, localClippingEnabled: true };

/** Colour of a face that is part of something, instead of the one of the matter. */
export type Tint = "support";

/** What the current step adds to the part. */
export interface Overlay {
  /** The part it is about. Nothing is shown on another one. */
  contentId: string;
  tints?: ReadonlyMap<number, Tint>;
  /** Coloured by these values, in place of its matter. */
  values?: ShownValues | null;
  /** Its faces can neither be hovered nor chosen, and the selection is not drawn. */
  isInert?: boolean;
  /** For a tool that aims at a point of an inert part. The line of sight is in the coordinates of the file. */
  onAim?: ((sight: Ray) => void) | undefined;
  /** Drawn with it, in the coordinates of the file. */
  scene: ReactNode;
}

export function Viewer({ overlay = null }: { overlay?: Overlay | null }) {
  const { t } = useTranslation();
  const [available] = useState(isWebGlAvailable);
  const container = useRef<HTMLDivElement>(null);
  const controller = useViewer((state) => state.controller);
  const mode = useViewer((state) => state.mode);
  const [lost, setLost] = useState(false);
  const part = useShownPart();
  const shownOverlay = overlay?.contentId === part?.id ? overlay : null;
  const onMissed = (event: MouseEvent) => {
    // Also called for the right button. With Ctrl, the user aims at something to add.
    if (event.type !== "click" || event.ctrlKey || !isPicking()) return;
    if (shownOverlay?.onAim && controller) shownOverlay.onAim(controller.rayThrough(event.clientX, event.clientY));
    else if (!part?.isChoice && !shownOverlay?.isInert) usePick.getState().clear();
  };

  if (!available) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <p className="max-w-md text-center text-muted">{t("viewer.unavailable")}</p>
      </div>
    );
  }
  return (
    <div
      ref={container}
      data-testid="viewer"
      data-mode={mode}
      data-part={part?.id}
      data-colored={Boolean(shownOverlay?.values)}
      data-aiming={Boolean(shownOverlay?.onAim)}
      className="viewer relative h-full overflow-hidden"
    >
      {/* By default, the view waits until the edge of a panel stops moving before it follows. */}
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={GRAPHICS}
        camera={{ fov: 35 }}
        resize={{ debounce: 0 }}
        raycaster={{ firstHitOnly: true }}
        onPointerMissed={onMissed}
      >
        <Scene container={container} part={part} overlay={shownOverlay} />
        <ContextWatch onChange={setLost} />
      </Canvas>
      {lost && (
        <div role="alert" className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
          <p className="max-w-md text-center">{t("viewer.lost")}</p>
        </div>
      )}
      <div className="absolute top-2 right-32">
        <IconButton icon={House} label={t("viewer.home")} onClick={() => controller?.home()} />
      </div>
      <NavigationBar />
    </div>
  );
}

interface SceneProps {
  container: React.RefObject<HTMLDivElement | null>;
  part: ShownPart | null;
  overlay: Overlay | null;
}

function Scene({ container, part, overlay }: SceneProps) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const [placement, setPlacement] = useState(() => gridPlacement(600, 0, 0));
  const showGrid = useViewer((state) => state.showGrid);
  const colors = useThemeColors();
  useThumbnail(part, colors);

  useEffect(() => {
    const onChange = (view: CameraView) => {
      const next = gridPlacement(view.distance, view.target.x, view.target.y);
      // The grid changes by steps: React does not have to follow every movement.
      setPlacement((previous) => (isSamePlacement(previous, next) ? previous : next));
      useViewer.getState().setGridSpacing(next.minor);
      container.current?.setAttribute(
        "data-camera",
        JSON.stringify({ ...view, target: view.target.toArray().map((value) => Number(value.toFixed(3))) }),
      );
    };
    const controller = new CameraController(camera, element, () => invalidate(), onChange);
    useViewer.getState().setController(controller);
    return () => {
      useViewer.getState().setController(null);
      controller.dispose();
    };
  }, [camera, element, invalidate, container]);

  useFrame(() => useViewer.getState().controller?.advance(performance.now()));

  return (
    <>
      {part && (
        <PartView
          part={part}
          colors={colors}
          tints={overlay?.tints}
          values={overlay?.values}
          isInert={overlay?.isInert}
        />
      )}
      {overlay?.scene}
      {showGrid && <GroundGrid placement={placement} colors={colors} />}
      <Hud>
        <Corners camera={camera} colors={colors} />
      </Hud>
    </>
  );
}

/** Windows may take the graphics card back at any time, when its driver restarts for example. */
function ContextWatch({ onChange }: { onChange: (lost: boolean) => void }) {
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const onLost = () => onChange(true);
    const onRestored = () => {
      onChange(false);
      invalidate(); // images are drawn on demand only: nothing else would ask for this one
    };
    element.addEventListener("webglcontextlost", onLost);
    element.addEventListener("webglcontextrestored", onRestored);
    return () => {
      element.removeEventListener("webglcontextlost", onLost);
      element.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [element, invalidate, onChange]);
  return null;
}

interface CornersProps {
  camera: PerspectiveCamera;
  colors: ThemeColors;
}

/** View cube and axes, drawn over the scene with the same orientation. */
const Corners = memo(function Corners({ camera, colors }: CornersProps) {
  const size = useThree((state) => state.size);
  const cube = useRef<Group>(null);
  const triad = useRef<Group>(null);
  useFrame(() => {
    cube.current?.quaternion.copy(camera.quaternion).invert();
    triad.current?.quaternion.copy(camera.quaternion).invert();
  });
  return (
    <>
      <OrthographicCamera makeDefault position={[0, 0, 200]} near={1} far={400} />
      <group ref={cube} position={[size.width / 2 - CUBE_MARGIN, size.height / 2 - CUBE_MARGIN, 0]}>
        <ViewCube
          colors={colors}
          onPress={(event, direction) => useViewer.getState().controller?.pressCube(event, direction)}
        />
      </group>
      <group ref={triad} position={[TRIAD_MARGIN - size.width / 2, TRIAD_MARGIN - size.height / 2, 0]}>
        <AxisTriad colors={colors} />
      </group>
    </>
  );
});
