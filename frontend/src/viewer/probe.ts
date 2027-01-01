import { type BufferGeometry, DoubleSide, Ray, Vector3 } from "three";

type Vector = readonly [number, number, number];

interface Probed {
  contentId: string;
  surface: BufferGeometry;
  /** Of the surface, in the file. */
  origin: Vector;
}

/** Kept out of React: nothing is drawn again when it changes. */
let probed: Probed | null = null;

/** The surface that is shown answers from now on. Returns how to forget it. */
export function probe(shown: Probed) {
  probed = shown;
  return () => {
    if (probed === shown) probed = null;
  };
}

/** Nothing of this part is in the way, from a point of the file. True as long as nothing is known about it. */
export function isClear(contentId: string, from: Vector, along: Vector): boolean {
  if (probed?.contentId !== contentId) return true;
  const start = new Vector3(...from).sub(new Vector3(...probed.origin));
  const ray = new Ray(start, new Vector3(...along).normalize());
  // The types say that there is always a hit.
  const hit = probed.surface.boundsTree?.raycastFirst(ray, DoubleSide) as object | null | undefined;
  return !hit;
}

/**
 * Whether the eye sees a point of the surface, which would hide itself: the way to the eye starts a little further.
 * Straight out of the matter for a surface that is almost in line with the eye. And along the line itself in a small
 * hole, where going straight out is enough to pass under the edge.
 */
export function isInSight(contentId: string, at: Vector, outwards: Vector, eye: Vector, step: number): boolean {
  const [point, out] = [new Vector3(...at), new Vector3(...outwards)];
  const sight = new Vector3(...eye).sub(point).normalize();
  const isClearAfter = (way: Vector3) =>
    isClear(contentId, point.clone().addScaledVector(way, step).toArray(), sight.toArray());
  return isClearAfter(out) || (sight.dot(out) > 0 && isClearAfter(sight));
}
