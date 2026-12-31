import { Html } from "@react-three/drei";
import { Lock, MoveHorizontal } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Quaternion, Vector3 } from "three";

import type { Language } from "@/i18n";
import type { Load, Part, Study, Support } from "@/lib/api/client";
import { type Item, itemsOf } from "@/lib/model/selection";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { forceDirection, surfacesOf, type Vector } from "@/lib/study/direction";
import { allLoads } from "@/lib/study/model";
import { describeForce } from "@/lib/study/names";
import { useThemeColors } from "@/viewer/themeColors";

import { type Arrow, arrowAt, arrowLength, beyond, outOfHole } from "./arrow";

/** Above this, one symbol stands for all: hundreds of holes may be chosen at once. */
const MAX_SYMBOLS = 8;

interface StudySceneProps {
  part: Part;
  /** With what is being written in the open tool, and without what is hidden. */
  study: Study;
  /** Of the whole study, hidden loads included: hiding one does not change the others. */
  largest_n: number;
}

/** Supports and loads, drawn on the part. */
export function StudyScene({ part, study, largest_n }: StudySceneProps) {
  return (
    <>
      {study.supports.map((support) => (
        <SupportSymbols key={support.id} part={part} support={support} />
      ))}
      {allLoads(study).map((load) => (
        <LoadArrows key={load.id} part={part} load={load} largest_n={largest_n} />
      ))}
    </>
  );
}

/** Where to draw something about each of these faces. */
function placesOf(part: Part, faces: readonly number[]) {
  const items = itemsOf(part, faces);
  return (items.length > MAX_SYMBOLS ? items.slice(0, 1) : items).map((item) => ({ item, at: centerOf(item) }));
}

const centerOf = (item: Item): Vector => ("hole" in item ? item.hole.center : item.face.center);

const LOOKS = {
  fixed: { icon: Lock, shape: "rounded-full" },
  sliding: { icon: MoveHorizontal, shape: "rounded-sm" },
};

function SupportSymbols({ part, support }: { part: Part; support: Support }) {
  const { t } = useTranslation();
  const places = useMemo(() => placesOf(part, support.faces), [part, support.faces]);
  const { icon: Icon, shape } = LOOKS[support.kind];
  const name = `${t("study.names.support", { number: support.number })} · ${t(`study.support.kinds.${support.kind}`)}`;
  return places.map(({ at }) => (
    <Mark key={at.join(" ")} at={at}>
      <span
        role="img"
        aria-label={name}
        className={`flex size-5 items-center justify-center bg-support text-white shadow ${shape}`}
      >
        <Icon size={12} strokeWidth={2.5} aria-hidden />
      </span>
    </Mark>
  ));
}

function LoadArrows({ part, load, largest_n }: { part: Part; load: Load; largest_n: number }) {
  const { t, i18n } = useTranslation();
  const unit = usePreferences((state) => state.preferences.force_unit);
  const { faces, direction, force_n } = load;
  const places = useMemo(() => placesOf(part, faces), [part, faces]);
  const along = useMemo(() => forceDirection(direction, surfacesOf(part, faces)), [part, faces, direction]);
  if (!along) return null;
  const radius = Math.hypot(...part.size_mm) / 2;
  const length = arrowLength(force_n, largest_n, radius);
  const force = describeForce(t, force_n, unit, i18n.language as Language);
  return places.map(({ item, at: middle }, index) => {
    const at = "hole" in item ? outOfHole(item.hole, along) : middle;
    const normal = "face" in item && item.face.kind === "plane" ? item.face.direction : null;
    const arrow = arrowAt(at, normal, along, length);
    const isPushing = arrow.end === at;
    return (
      <group key={at.join(" ")}>
        <ArrowShape arrow={arrow} length={length} radius={radius} />
        {/* The force is shared between the faces: writing it on each one would multiply it. */}
        {index === 0 && force_n > 0 && (
          <Mark at={beyond(arrow, isPushing, LABEL_GAP * radius)}>
            <span className="rounded border border-load bg-surface px-1 text-xs whitespace-nowrap text-ink shadow-sm">
              {places.length > 1 ? t("study.load.in_total", { force }) : force}
            </span>
          </Mark>
        )}
      </group>
    );
  });
}

/** Something of the page, laid on a point of the 3D view. It lets the mouse through. */
function Mark({ at, children }: { at: Vector; children: React.ReactNode }) {
  return (
    <Html center position={[...at]} zIndexRange={[0, 0]} pointerEvents="none" className="pointer-events-none">
      {children}
    </Html>
  );
}

const UP = new Vector3(0, 1, 0);

/** Of the radius of the part. */
const LABEL_GAP = 0.07;
const SHAFT = 0.01;
const HEAD = { radius: 0.028, length: 0.09 };

function ArrowShape({ arrow: { start, end }, length, radius }: { arrow: Arrow; length: number; radius: number }) {
  const { load: color } = useThemeColors();
  const from = new Vector3(...start);
  const turn = new Quaternion().setFromUnitVectors(UP, new Vector3(...end).sub(from).normalize());
  const head = Math.min(HEAD.length * radius, 0.6 * length);
  const shaft = length - head;
  // Twice: the part hides the first one, and the second one is then seen through it.
  return (
    <group position={from} quaternion={turn}>
      {[false, true].map((isGhost) => {
        const material = (
          <meshBasicMaterial
            color={color}
            toneMapped={false}
            transparent={isGhost}
            opacity={isGhost ? 0.5 : 1}
            depthTest={!isGhost}
            depthWrite={!isGhost}
          />
        );
        return (
          <group key={String(isGhost)}>
            <mesh position={[0, shaft / 2, 0]} raycast={ignorePointer}>
              <cylinderGeometry args={[SHAFT * radius, SHAFT * radius, shaft, 16]} />
              {material}
            </mesh>
            <mesh position={[0, shaft + head / 2, 0]} raycast={ignorePointer}>
              <coneGeometry args={[HEAD.radius * radius, head, 24]} />
              {material}
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function ignorePointer() {
  // An arrow is only drawn: the face behind it receives the mouse.
}
