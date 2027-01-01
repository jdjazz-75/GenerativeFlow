/** How many times larger than they are the movements of the part are drawn. */
import type { Surface, SurfaceCase } from "./surfaceFile";

/** Share of the largest dimension of the part. */
const SEEN = 0.1;
/** Any more, and the part would leave the view. */
const TOO_FAR = 0.5;
/** Below, there is nothing but rounding. */
const STILL = 1e-7;

/** There and back. */
export const TURN_MS = 2000;

export interface Factors {
  /** Chosen for the user. */
  first: number;
  least: number;
  most: number;
  /** Each one has a whole number, for a slider. */
  stops: { first: number; last: number; at: (stop: number) => number; of: (factor: number) => number };
  /** The closest one that can be chosen. */
  nearest: (factor: number) => number;
}

const oneDigit = (value: number) => Number(value.toPrecision(1));

/** For a part of this size whose points move by this much at most. Null when nothing moves. */
export function factorsOf(maxMm: number, sizeMm: number): Factors | null {
  if (maxMm <= STILL * sizeMm) return null;
  const visible = oneDigit((SEEN * sizeMm) / maxMm);
  const isRealOneInView = maxMm <= TOO_FAR * sizeMm;
  // Nothing is more honest than the real shape: it can always be chosen.
  const [least, most] = [Math.min(1, visible), Math.max(1, (TOO_FAR / SEEN) * visible)];
  const perUnit = 10 ** -Math.floor(Math.log10(most / 50));
  const stops = { first: Math.floor(least * perUnit), last: Math.ceil(most * perUnit) };
  const nearest = (factor: number) => Math.min(most, Math.max(least, factor));
  return {
    first: isRealOneInView ? Math.max(1, visible) : visible,
    least,
    most,
    stops: {
      ...stops,
      at: (stop) => nearest(stop / perUnit),
      of: (factor) => (factor <= least ? stops.first : factor >= most ? stops.last : Math.round(factor * perUnit)),
    },
    nearest,
  };
}

/** The factor at this time of the animation, which starts from the bent shape. */
export const amountAt = (factor: number, elapsedMs: number) =>
  (factor * (1 + Math.cos((2 * Math.PI * elapsedMs) / TURN_MS))) / 2;

/** The surface as it is drawn. */
export function bent(surface: Surface, { displacement }: SurfaceCase, amount: number): Surface {
  if (amount === 0) return surface;
  return { ...surface, positions: surface.positions.map((place, index) => place + amount * (displacement[index] ?? 0)) };
}
