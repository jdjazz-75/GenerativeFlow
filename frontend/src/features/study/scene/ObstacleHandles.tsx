import { TransformControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { type ComponentRef, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { type Group, Quaternion, Vector3 } from "three";

import type { Obstacle, Part } from "@/lib/api/client";
import { type Grabbed, movedBy, type ObstacleInput, resizedBy, spaceOf, stepOf } from "@/lib/study/obstacles";
import { useStudyStore } from "@/lib/study/studyStore";
import { usePick } from "@/viewer/pickStore";
import { useViewer } from "@/viewer/viewerStore";

import { anchorOf, turnOf } from "./pose";

type Handles = ComponentRef<typeof TransformControls>;

/** Compared with the usual size of these handles. */
const SIZE = 0.8;

interface ObstacleHandlesProps {
  part: Part;
  input: ObstacleInput;
  /** What is drawn: the input, with the values that nobody chose. */
  obstacle: Obstacle;
}

/** Handles of the obstacle that is being written. They only fill in the fields of its tool. */
export function ObstacleHandles({ part, input, obstacle }: ObstacleHandlesProps) {
  const target = useRef<Group>(null);
  const handles = useRef<Handles>(null);
  const grabbed = useRef<(Grabbed & { anchor: Vector3; back: Quaternion }) | null>(null);
  // Where the view listens to the mouse. The handles must be warned after it.
  const element = useThree(({ events, gl }) => (events.connected as HTMLElement | undefined) ?? gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const step = stepOf(part);
  const pose = useMemo(() => {
    const space = spaceOf(part, obstacle);
    return space && { anchor: anchorOf(space), turn: turnOf(space) };
  }, [part, obstacle]);

  // The fields have the last word: the handles come back on what they say.
  useLayoutEffect(() => {
    if (!pose || !target.current) return;
    target.current.position.copy(pose.anchor);
    target.current.quaternion.copy(pose.turn);
    target.current.scale.set(1, 1, 1);
    invalidate();
  });

  useEffect(() => {
    const controls = handles.current;
    if (!controls) return;
    const { setOnHandle } = useViewer.getState();
    // The part behind a handle must not be hovered nor chosen. A click comes after the button is released:
    // the answer only changes when the mouse moves.
    const watch = () => {
      const isOnHandle = (controls as unknown as { axis: string | null }).axis !== null;
      setOnHandle(isOnHandle);
      if (isOnHandle) usePick.getState().hover(part.id, []);
    };
    controls.connect(element); // again after `dispose`, when React runs its effects twice
    element.addEventListener("pointermove", watch);
    return () => {
      element.removeEventListener("pointermove", watch);
      controls.dispose();
      setOnHandle(false);
      useViewer.getState().controller?.suspend(false); // closed with Escape while a handle was held
    };
  }, [element, part.id]);

  const take = () => {
    if (!pose) return;
    useViewer.getState().controller?.suspend(true);
    grabbed.current = { input, obstacle, anchor: pose.anchor, back: pose.turn.clone().invert() };
  };
  const release = () => {
    useViewer.getState().controller?.suspend(false);
    grabbed.current = null;
  };
  const follow = () => {
    const [held, object] = [grabbed.current, target.current];
    if (!held || !object) return;
    const by = object.position.clone().sub(held.anchor).applyQuaternion(held.back);
    const changes =
      input.handles === "move" ? movedBy(held, by.toArray(), step) : resizedBy(held, object.scale.toArray(), step);
    useStudyStore.getState().change(changes);
  };

  const isCylinder = obstacle.shape === "cylinder";
  const isMoving = input.handles === "move";
  return (
    <>
      <group ref={target} />
      <TransformControls
        ref={handles}
        object={target as React.RefObject<Group>}
        domElement={element}
        mode={isMoving ? "translate" : "scale"}
        space="local"
        size={SIZE}
        // A cylinder only slides along its axis. It has one length, and one diameter.
        showX={!isCylinder || !isMoving}
        showY={!isCylinder}
        onMouseDown={take}
        onMouseUp={release}
        onObjectChange={follow}
      />
    </>
  );
}
