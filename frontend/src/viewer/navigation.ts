/** Rules of 3D navigation, without any rendering. Z is up, lengths are in mm, angles in radians. */
import { MOUSE } from "three";

import type { Language } from "@/i18n";
import { formatNumber } from "@/lib/format";

/** What the left button does. The middle button always follows Fusion. */
export type NavigationMode = "select" | "orbit" | "pan" | "zoom";

export type Direction = readonly [number, number, number];

/** The usual side: front, right and top. */
export const HOME_DIRECTION: Direction = [1, -1, 0.9];

/** A press that moves less than this is a click. */
export const CLICK_TOLERANCE_PX = 3;

const LEFT_BUTTON = { select: null, orbit: MOUSE.ROTATE, pan: MOUSE.PAN, zoom: MOUSE.DOLLY } as const;

/** OrbitControls turns PAN into ROTATE while Shift is held: exactly the gestures of Fusion. */
export const mouseButtonsFor = (mode: NavigationMode) => ({
  LEFT: LEFT_BUTTON[mode],
  MIDDLE: MOUSE.PAN,
  RIGHT: null,
});

/** The `dblclick` event only exists for the left button. */
export function createDoublePressDetector(intervalMs = 350, tolerancePx = 5) {
  let last: { time: number; x: number; y: number } | null = null;
  const isNearLast = (x: number, y: number) =>
    last !== null && Math.hypot(x - last.x, y - last.y) <= tolerancePx;
  return {
    /** Return true for the second press of a pair. */
    press(time: number, x: number, y: number) {
      const isDouble = last !== null && time - last.time <= intervalMs && isNearLast(x, y);
      last = isDouble ? null : { time, x, y };
      return isDouble;
    },
    /** A press that ends elsewhere was a drag: it does not start a pair. */
    release(x: number, y: number) {
      if (!isNearLast(x, y)) last = null;
    },
  };
}

const GRID_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const LINES_ACROSS_VIEW = 60;

/** Spacing of the ground grid for a camera distance: about sixty lines, one numbered out of five. */
export function gridStep(distance: number) {
  const minor = GRID_STEPS.find((step) => step >= distance / LINES_ACROSS_VIEW) ?? 1000;
  return { minor, major: minor * 5 };
}

export interface GridPlacement {
  minor: number;
  major: number;
  /** Numbered line closest to the centre of the view, on each axis. */
  x: number;
  y: number;
}

export function gridPlacement(distance: number, targetX: number, targetY: number): GridPlacement {
  const { minor, major } = gridStep(distance);
  const nearest = (value: number) => Math.round(value / major) * major + 0; // no negative zero
  return { minor, major, x: nearest(targetX), y: nearest(targetY) };
}

export const isSamePlacement = (a: GridPlacement, b: GridPlacement) =>
  a.major === b.major && a.x === b.x && a.y === b.y;

/** Numbers written along an axis, around a position. Zero is written once, at the origin. */
export const graduations = (center: number, major: number, language: Language) =>
  Array.from({ length: 15 }, (_, index) => center + (index - 7) * major)
    .filter((value) => value !== 0)
    .map((value) => ({ value, text: formatNumber(value, language) }));

const FRONT = -Math.PI / 2;

/** Where the camera stands to look from a direction. From above and below, X points right. */
export function viewAngles([x, y, z]: Direction) {
  return {
    azimuth: x === 0 && y === 0 ? FRONT : Math.atan2(y, x),
    polar: Math.acos(z / Math.hypot(x, y, z)),
  };
}

/** The angle equal to `to`, modulo a full turn, that is closest to `from`. */
export const nearestAngle = (from: number, to: number) =>
  to + Math.round((from - to) / (2 * Math.PI)) * 2 * Math.PI;

/** Leaves the navigation bar, at the bottom of the view, out of the part. */
const FRAMING_MARGIN = 1.2;

/** Distance from which a sphere fits in the view, with a margin. */
export function framingDistance(radius: number, verticalFovDegrees: number, aspect: number) {
  const halfVertical = (verticalFovDegrees * Math.PI) / 360;
  const halfHorizontal = Math.atan(Math.tan(halfVertical) * aspect);
  return (radius * FRAMING_MARGIN) / Math.sin(Math.min(halfVertical, halfHorizontal));
}
