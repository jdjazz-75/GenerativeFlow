import { useFrame } from "@react-three/fiber";
import { type ReactNode, useState } from "react";
import { Vector3 } from "three";

import { moved, type Vector } from "@/lib/study/direction";
import { Mark } from "@/viewer/Mark";
import { isClear } from "@/viewer/probe";
import { useClippingPlane } from "@/viewer/section";

interface ExtremeMarkProps {
  partId: string;
  /** Of the whole part. */
  radius: number;
  /** On its surface, in the coordinates of the file. */
  at: Vector;
  /** Out of the matter. */
  outwards: Vector;
  text: ReactNode;
}

/** Where an announced value is. Fainter when the part is in front of it, and absent when it is cut away. */
export function ExtremeMark({ partId, radius, at, outwards, text }: ExtremeMarkProps) {
  const plane = useClippingPlane(partId, radius);
  const [isBehind, setBehind] = useState(false);
  const isCut = plane !== null;
  useFrame(({ camera }) => {
    const from = moved(at, outwards, radius / 500); // off the surface itself
    const towardsCamera = camera.position.clone().sub(new Vector3(...from));
    // What the section plane hides does not hide anything, and the rest is open.
    const isHidden = !isCut && !isClear(partId, from, towardsCamera.toArray());
    if (isHidden !== isBehind) setBehind(isHidden);
  });
  if (plane && plane.distanceToPoint(new Vector3(...at)) < 0) return null;
  return (
    <Mark at={at}>
      <div className={`relative size-3 rounded-full border-2 border-ink bg-surface ${isBehind ? "opacity-60" : ""}`}>
        <span className="absolute bottom-full left-full rounded border border-line bg-surface px-1.5 py-0.5 text-xs whitespace-nowrap shadow-sm">
          {text}
        </span>
      </div>
    </Mark>
  );
}
