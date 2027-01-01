/** What was computed at one point after the other, for one load case. */
export interface SurfaceCase {
  /** 1 too close to a support or a load to be trusted, 0 elsewhere. */
  unreliable: Float32Array;
  /** Three numbers for each point, in mm. */
  displacement: Float32Array;
  /** Von Mises, in MPa. */
  stress: Float32Array;
  /** The strongest tension or compression, with its sign, in MPa. */
  pull: Float32Array;
  /** Three numbers for each end of an edge. */
  edgeDisplacement: Float32Array;
}

/** The surface of the part, cut finely enough to show the values, relative to the origin of its mesh. */
export interface Surface {
  positions: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  /** Two ends for each segment. */
  edges: Float32Array;
  cases: SurfaceCase[];
}

const HEADER_BYTES = 20;

/** Read the format of specs/005-analyse-statique/contracts/surface.md, without any copy. */
export function parseSurface(buffer: ArrayBuffer): Surface {
  const signature = String.fromCharCode(...new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)));
  if (signature !== "GFR1" || buffer.byteLength < HEADER_BYTES) throw new Error("damaged results");
  const [points = 0, triangles = 0, ends = 0, cases = 0] = new Uint32Array(buffer, 4, 4);
  const perCase = 6 * points + 3 * ends;
  const numbers = 6 * points + 3 * triangles + 3 * ends + cases * perCase;
  if (buffer.byteLength !== HEADER_BYTES + 4 * numbers) throw new Error("damaged results");

  let at = HEADER_BYTES;
  const next = <T>(Kind: new (buffer: ArrayBuffer, at: number, length: number) => T, length: number): T => {
    const block = new Kind(buffer, at, length);
    at += 4 * length;
    return block;
  };
  return {
    positions: next(Float32Array, 3 * points),
    normals: next(Float32Array, 3 * points),
    triangles: next(Uint32Array, 3 * triangles),
    edges: next(Float32Array, 3 * ends),
    cases: Array.from({ length: cases }, () => ({
      unreliable: next(Float32Array, points),
      displacement: next(Float32Array, 3 * points),
      stress: next(Float32Array, points),
      pull: next(Float32Array, points),
      edgeDisplacement: next(Float32Array, 3 * ends),
    })),
  };
}
