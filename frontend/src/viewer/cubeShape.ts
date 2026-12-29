import { BoxGeometry, type BufferGeometry, Vector3 } from "three";

import type { Direction } from "./navigation";

/** Side of the view cube on screen, in pixels. */
export const CUBE_SIZE = 64;
const HALF = CUBE_SIZE / 2;

/** The higher, the finer the rounding of the edges, and the crisper the outline of the bevels. */
export const EDGE_SHARPNESS = 20;
export const BEVEL_SHARPNESS = 60;
/** Where the bevel cuts a corner: 3 leaves it whole, 2 reaches the middle of the edges. */
export const BEVEL = 2.7;
/** Beyond this distance from the centre of a face, the mouse is on its edges. The bevels end there. */
export const FACE_ZONE = (BEVEL - 2) * HALF;
const SEGMENTS = 48;

/**
 * Move a point to the surface of the view cube, in the same direction from the centre.
 *
 * The shape is a playing die: six flat faces joined by finely rounded edges, and eight corners cut by
 * a flat bevel. The curvature changes gradually, so the light slides on it without any visible seam.
 */
export function toSurface(point: Vector3) {
  const [x, y, z] = point.toArray().map((value) => Math.abs(value) / HALF) as [number, number, number];
  const edges = (x ** EDGE_SHARPNESS + y ** EDGE_SHARPNESS + z ** EDGE_SHARPNESS) ** (1 / EDGE_SHARPNESS);
  const bevel = (x + y + z) / BEVEL;
  return point.divideScalar((edges ** BEVEL_SHARPNESS + bevel ** BEVEL_SHARPNESS) ** (1 / BEVEL_SHARPNESS));
}

/** Outline of the view cube. The shades of its surface are computed for each pixel, in CubeMaterial. */
export function cubeGeometry(): BufferGeometry {
  const geometry = new BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE, SEGMENTS, SEGMENTS, SEGMENTS);
  const position = geometry.getAttribute("position");
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    toSurface(point.fromBufferAttribute(position, i));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeBoundingSphere();
  return geometry;
}

/** The face, edge or corner of the view cube at a point of its surface. */
export function cubeZone({ x, y, z }: Vector3): Direction {
  const side = (value: number) => (Math.abs(value) > FACE_ZONE ? Math.sign(value) : 0);
  return [side(x), side(y), side(z)];
}

/** From the centre of the view cube to the middle of an edge. */
export const CUBE_EDGE_DISTANCE = toSurface(new Vector3(1, 1, 0)).length();

/** Turn of the camera that keeps the edges of the view cube under a mouse moving by (dx, dy) pixels. */
export function cubeTurn(dx: number, dy: number) {
  return { azimuth: -dx / CUBE_EDGE_DISTANCE, polar: -dy / CUBE_EDGE_DISTANCE };
}
