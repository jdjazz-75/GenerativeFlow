import { Lock, MoveHorizontal } from "lucide-react";
import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Quaternion, Vector3 } from "three";

import type { Language } from "@/i18n";
import type { Load, Part, Study, Support } from "@/lib/api/client";
import { type Item, itemsOf } from "@/lib/model/selection";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { forceDirection, surfacesOf, type Vector } from "@/lib/study/direction";
import { describeForce } from "@/lib/study/names";
import { Mark } from "@/viewer/Mark";
import { useThemeColors } from "@/viewer/themeColors";

import { type Arrow, arrowAt, arrowLength, beyond, outOfHole } from "./arrow";
import { Obstacles } from "./Obstacles";

/** Above this, one symbol stands for all: hundreds of holes may be chosen at once. */
const MAX_SYMBOLS = 8;

interface StudySceneProps {
  part: Part;
  /** With what is being written in the open tool, and without what is hidden. */
  study: Study;
  /** Of the whole study, hidden loads included: hiding one does not change the others. */
  largest_n: number;
  /** The loads of the other cases are only outlined: they do not act together. */
  shownCaseId: string;
  /** The element of the open tool, clear in any case. */
  writtenId: string | null;
}

/**
 * Supports, loads and spaces to keep empty, drawn on the part. Each of them is only drawn again when it
 * changes: the others stay as they are while a handle is dragged.
 */
export function StudyScene({ part, study, largest_n, shownCaseId, writtenId }: StudySceneProps) {
  return (
    <>
      {study.supports.map((support) => (
        <SupportSymbols key={support.id} part={part} support={support} />
      ))}
      {study.load_cases.flatMap(({ id, loads }) =>
        loads.map((load) => (
          <LoadArrows
            key={load.id}
            part={part}
            load={load}
            largest_n={largest_n}
            isFaint={id !== shownCaseId && load.id !== writtenId}
          />
        )),
      )}
      <Obstacles part={part} obstacles={study.obstacles} writtenId={writtenId} />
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

interface SupportSymbolsProps {
  part: Part;
  support: Support;
}

const SupportSymbols = memo(function SupportSymbols({ part, support }: SupportSymbolsProps) {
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
});

interface LoadArrowsProps {
  part: Part;
  load: Load;
  largest_n: number;
  isFaint: boolean;
}

const LoadArrows = memo(function LoadArrows({ part, load, largest_n, isFaint }: LoadArrowsProps) {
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
        <ArrowShape arrow={arrow} length={length} radius={radius} isFaint={isFaint} />
        {/* The force is shared between the faces: writing it on each one would multiply it. */}
        {index === 0 && force_n > 0 && !isFaint && (
          <Mark at={beyond(arrow, isPushing, LABEL_GAP * radius)}>
            <span className="rounded border border-load bg-surface px-1 text-xs whitespace-nowrap text-ink shadow-sm">
              {places.length > 1 ? t("study.load.in_total", { force }) : force}
            </span>
          </Mark>
        )}
      </group>
    );
  });
});

const UP = new Vector3(0, 1, 0);

/** Of the radius of the part. */
const LABEL_GAP = 0.07;
const SHAFT = 0.01;
const HEAD = { radius: 0.028, length: 0.09 };

/**
 * The part hides the clear arrow, and the ghost is then seen through it. A faint one is its own ghost.
 * All of them are transparent, to come after the matter to preserve and the obstacles, which would cover them.
 */
const PASSES = {
  clear: { opacity: 1, transparent: true, depthTest: true, depthWrite: true },
  ghost: { opacity: 0.5, transparent: true, depthTest: false, depthWrite: false },
  faint: { opacity: 0.3, transparent: true, depthTest: false, depthWrite: false },
};

interface ArrowShapeProps {
  arrow: Arrow;
  length: number;
  radius: number;
  isFaint: boolean;
}

function ArrowShape({ arrow: { start, end }, length, radius, isFaint }: ArrowShapeProps) {
  const { load: color } = useThemeColors();
  const from = new Vector3(...start);
  const turn = new Quaternion().setFromUnitVectors(UP, new Vector3(...end).sub(from).normalize());
  const head = Math.min(HEAD.length * radius, 0.6 * length);
  const shaft = length - head;
  return (
    <group position={from} quaternion={turn}>
      {(isFaint ? (["faint"] as const) : (["clear", "ghost"] as const)).map((pass) => {
        const material = <meshBasicMaterial color={color} toneMapped={false} {...PASSES[pass]} />;
        return (
          <group key={pass}>
            <mesh position={[0, shaft / 2, 0]} renderOrder={5} raycast={ignorePointer}>
              <cylinderGeometry args={[SHAFT * radius, SHAFT * radius, shaft, 16]} />
              {material}
            </mesh>
            <mesh position={[0, shaft + head / 2, 0]} renderOrder={5} raycast={ignorePointer}>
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
