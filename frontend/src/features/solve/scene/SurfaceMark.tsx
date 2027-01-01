import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, useRef, useState } from "react";
import { Vector3 } from "three";

import type { Vector } from "@/lib/study/direction";
import { Mark } from "@/viewer/Mark";
import { isInSight } from "@/viewer/probe";
import { useClippingPlane } from "@/viewer/section";

interface SurfaceMarkProps {
  partId: string;
  /** Of the whole part. */
  radius: number;
  /** On its surface, in the coordinates of the file. */
  at: Vector;
  /** Out of the matter. */
  outwards: Vector;
  /** Chosen by the user. Its text goes the other way, so that both can be read at the same place. */
  isChosen?: boolean;
  /** What is written beside it. */
  children: ReactNode;
}

/**
 * A point of the part with its values. Fainter when the part is in front of it, except for the text that the user
 * asked for. Absent when it is cut away.
 */
export function SurfaceMark({ partId, radius, at, outwards, isChosen = false, children }: SurfaceMarkProps) {
  const plane = useClippingPlane(partId, radius);
  const invalidate = useThree((state) => state.invalidate);
  const text = useRef<HTMLDivElement>(null);
  const [isBehind, setBehind] = useState(false);
  const [isOnLeft, setOnLeft] = useState(false);
  const [isBelow, setBelow] = useState(isChosen);
  const isCut = plane !== null;
  useFrame(({ camera, size }) => {
    // What the section plane hides does not hide anything, and the rest is open.
    setBehind(!isCut && !isInSight(partId, at, outwards, camera.position.toArray(), radius / 500));

    const { offsetWidth: width = 0, offsetHeight: height = 0 } = text.current ?? {};
    const { x, y } = new Vector3(...at).project(camera);
    setOnLeft(((x + 1) / 2) * size.width + width > size.width);
    const fromTop = ((1 - y) / 2) * size.height;
    setBelow(isChosen ? fromTop + height < size.height : fromTop < height);
  });
  if (plane && plane.distanceToPoint(new Vector3(...at)) < 0) return null;
  const dot = isChosen ? `border-surface ${isBehind ? "bg-accent/50" : "bg-accent"}` : "border-ink bg-surface";
  return (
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
  );
}
