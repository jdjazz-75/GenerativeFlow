import type { Face, Hole, Part } from "@/lib/api/client";

const face = (kind: Face["kind"], area_mm2: number, smooth_neighbours: number[] = []): Face => ({
  kind,
  area_mm2,
  center: [0, 0, 0],
  direction: kind === "plane" ? [0, 0, 1] : null,
  radius_mm: null,
  smooth_neighbours,
  mesh: { first_triangle: 0, triangle_count: 1, first_vertex: 0, vertex_count: 3 },
});

const hole = (faces: number[], diameter_mm: number, length_mm = 20): Hole => ({
  faces,
  diameter_mm,
  length_mm,
  axis: [0, 0, 1],
  center: [0, 0, 0],
});

/**
 * Faces 0 to 2: a plane, a fillet, another surface, in a smooth chain that ends in the second hole.
 * Then four holes, the second one in two halves.
 */
export const examplePart: Part = {
  id: "part",
  file_name: "example.step",
  size_mm: [80, 40, 20],
  origin_mm: [0, 0, 0],
  volume_mm3: 60_000,
  unit: "mm",
  is_size_doubtful: false,
  has_ignored_shapes: false,
  faces: [
    face("plane", 1000, [1]),
    face("cylinder", 20.5, [0, 2]),
    face("other", 3, [1, 4]),
    face("cylinder", 75.4),
    face("cylinder", 157.08, [2]),
    face("cylinder", 157.08),
    face("cylinder", 314.16),
    face("cylinder", 314.2),
  ],
  holes: [hole([3], 3, 8), hole([4, 5], 5), hole([6], 5), hole([7], 5.004)],
};
