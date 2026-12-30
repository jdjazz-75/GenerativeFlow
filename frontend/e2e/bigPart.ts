import type { Page } from "@playwright/test";

const ACROSS = 500;
const DOWN = 500;
const PATCH = { across: 20, down: 25 };
const RADIUS = 50;

/** A bumpy ball of 500,000 triangles in 500 faces: the largest part the 3D view must keep fluid. */
function buildBall() {
  const positions: number[] = [];
  const triangles: number[] = [];
  const edges: number[] = [];
  const faces = [];
  const point = (i: number, j: number) => {
    const [around, polar] = [((i % ACROSS) / ACROSS) * 2 * Math.PI, (j / DOWN) * Math.PI];
    const radius = RADIUS + 2 * Math.sin(8 * around) * Math.sin(polar) ** 2 * Math.sin(8 * polar);
    return [
      radius * Math.sin(polar) * Math.cos(around),
      radius * Math.sin(polar) * Math.sin(around),
      radius * Math.cos(polar),
    ];
  };
  for (let left = 0; left < ACROSS; left += PATCH.across) {
    for (let top = 0; top < DOWN; top += PATCH.down) {
      const [firstVertex, firstTriangle] = [positions.length / 3, triangles.length / 3];
      const at = (i: number, j: number) => firstVertex + i * (PATCH.down + 1) + j;
      for (let i = 0; i <= PATCH.across; i++) {
        for (let j = 0; j <= PATCH.down; j++) positions.push(...point(left + i, top + j));
      }
      for (let i = 0; i < PATCH.across; i++) {
        for (let j = 0; j < PATCH.down; j++) {
          triangles.push(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j));
        }
      }
      for (let j = 0; j < PATCH.down; j++) edges.push(...point(left, top + j), ...point(left, top + j + 1));
      faces.push({
        kind: "other",
        area_mm2: 60,
        center: [0, 0, 0],
        direction: null,
        radius_mm: null,
        smooth_neighbours: [],
        mesh: {
          first_triangle: firstTriangle,
          triangle_count: triangles.length / 3 - firstTriangle,
          first_vertex: firstVertex,
          vertex_count: positions.length / 3 - firstVertex,
        },
      });
    }
  }
  const normals = positions.map((value) => value / RADIUS); // close enough for the light
  const header = Buffer.alloc(16);
  header.write("GFM1", "ascii");
  [positions.length, triangles.length, edges.length].forEach((count, i) => header.writeUInt32LE(count / 3, 4 + 4 * i));
  const bytes = (values: Float32Array | Uint32Array) => Buffer.from(values.buffer);
  const mesh = Buffer.concat([
    header,
    bytes(new Float32Array(positions)),
    bytes(new Float32Array(normals)),
    bytes(new Uint32Array(triangles)),
    bytes(new Float32Array(edges)),
  ]);
  const part = {
    id: "ball",
    file_name: "ball.step",
    size_mm: [100, 100, 100],
    origin_mm: [0, 0, 0],
    volume_mm3: 523_600,
    unit: "mm",
    is_size_doubtful: false,
    has_ignored_shapes: false,
    faces,
    holes: [],
  };
  return { part, mesh };
}

/** Answer in place of the engine, whose CAD kernel would take minutes to mesh such a part. */
export async function serveBigPart(page: Page) {
  const { part, mesh } = buildBall();
  await page.route("**/api/model", (route) => route.fulfill({ json: { part, choice: null } }));
  await page.route("**/api/model/meshes/ball", (route) =>
    route.fulfill({ body: mesh, contentType: "application/octet-stream" }),
  );
}
