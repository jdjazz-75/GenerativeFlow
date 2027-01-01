import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, useRef, useState } from "react";
import { type Group, Vector3 } from "three";

import { moved, type Vector } from "@/lib/study/direction";
import { Mark } from "@/viewer/Mark";
import { isInSight } from "@/viewer/probe";
import { useClippingPlane } from "@/viewer/section";
import type { Bend } from "@/viewer/valueGeometry";

import { AFTER_MOTION } from "./Motion";

interface SurfaceMarkProps {
  partId: string;
  /** Of the whole part. */
  radius: number;
  /** On its surface, in the coordinates of the file. */
  at: Vector;
  /** Out of the matter. */
  outwards: Vector;
  /** Where the point goes when the part is bent, in mm, and how much it is. */
  moves: Vector;
  bend: Bend;
  /** Chosen by the user. Its text goes the other way, so that both can be read at the same place. */
  isChosen?: boolean;
  /** What is written beside it. */
  children: ReactNode;
}

/**
 * A point of the part with its values. Fainter when the part is in front of it, except for the text that the user
 * asked for. Absent when it is cut away.
 */
export function SurfaceMark(props: SurfaceMarkProps) {
  const { partId, radius, at, outwards, moves, bend, isChosen = false, children } = props;
  const plane = useClippingPlane(partId, radius);
  const invalidate = useThree((state) => state.invalidate);
  const place = useRef<Group>(null);
  const text = useRef<HTMLDivElement>(null);
  const [isAway, setAway] = useState(false);
  const [isBehind, setBehind] = useState(false);
  const [isOnLeft, setOnLeft] = useState(false);
  const [isBelow, setBelow] = useState(isChosen);
  const isCut = plane !== null;
  useFrame(({ camera, size }) => {
    const shift = moved([0, 0, 0], moves, bend.value);
    place.current?.position.set(...shift);
    const drawn = new Vector3(...at).add(new Vector3(...shift));
    setAway(plane !== null && plane.distanceToPoint(drawn) < 0);
    // What the section plane hides does not hide anything, and the rest is open. What is around the point moves with
    // it: looking at the original shape, from as far, gives the answer.
    const eye = moved(camera.position.toArray(), shift, -1);
    setBehind(!isCut && !isInSight(partId, at, outwards, eye, radius / 500));

    const { offsetWidth: width = 0, offsetHeight: height = 0 } = text.current ?? {};
    const { x, y } = drawn.project(camera);
    setOnLeft(((x + 1) / 2) * size.width + width > size.width);
    const fromTop = ((1 - y) / 2) * size.height;
    setBelow(isChosen ? fromTop + height < size.height : fromTop < height);
  }, AFTER_MOTION);
  if (isAway) return null;
  const dot = isChosen ? `border-surface ${isBehind ? "bg-accent/50" : "bg-accent"}` : "border-ink bg-surface";
  return (
    <group ref={place}>
      <Mark at={at}>
        <div className={`relative size-3 rounded-full border-2 ${dot} ${isBehind && !isChosen ? "opacity-60" : ""}`}>
          <div
            ref={(node) => {
              text.current = node;
              if (node) invalidate(); // its size is known from now on
            }}
            className={`absolute w-max rounded border border-line bg-surface px-1.5 py-0.5 text-xs shadow-sm ${isOnLeft ? "right-full" : "left-full"} ${isBelow ? "top-full" : "bottom-full"}`}
          >
            {children}
          </div>
        </div>
      </Mark>
    </group>
  );
}
