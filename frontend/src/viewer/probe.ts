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
