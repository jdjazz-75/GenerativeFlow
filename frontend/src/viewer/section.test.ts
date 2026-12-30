import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { beforeEach, describe, expect, it } from "vitest";

import { examplePart } from "@/test/parts";

import { clippingPlane, sectionRaycast, sideFacing, stopsAlong, useSection } from "./section";

/** 80 x 40 x 20 mm, around a point that is not the origin. */
const part = { ...examplePart, origin_mm: [100, 0.05, -5] as [number, number, number] };

describe("positions of the section plane", () => {
  it("go from one end of the part to the other, through round numbers", () => {
    const x = stopsAlong(part, "x");
    expect([x.at(x.first), x.at(x.first + 1), x.at(x.last)]).toEqual([60, 60.1, 140]);
    const y = stopsAlong(part, "y");
    expect([y.at(y.first), y.at(y.last)]).toEqual([-19.95, 20.05]);
    expect(y.at(y.first + 1)).toBeCloseTo(-19.9, 9);
    const z = stopsAlong(part, "z");
    expect([z.at(z.first), z.at(z.last)]).toEqual([-15, 5]);
  });

  it("are found again from the position, ends included", () => {
    const stops = stopsAlong(part, "y");
    for (const stop of [stops.first, stops.first + 1, 0, 37, stops.last - 1, stops.last]) {
      expect(stops.of(stops.at(stop))).toBe(stop);
    }
  });

  it("are as fine for a tiny part and as easy to cross for a huge one", () => {
    for (const size of [0.5, 9, 80, 250, 3000]) {
      const { first, last } = stopsAlong({ size_mm: [size, 1, 1], origin_mm: [0, 0, 0] }, "x");
      expect(last - first).toBeGreaterThanOrEqual(200);
      expect(last - first).toBeLessThanOrEqual(2002);
    }
  });
});

describe("the hidden side", () => {
  it("is the one the camera looks at, so that the inside is visible", () => {
    const start = { azimuth: -Math.PI / 4, polar: 0.9 }; // from the right, the front and above
    expect([sideFacing(start, "x"), sideFacing(start, "y"), sideFacing(start, "z")]).toEqual([1, -1, 1]);
    const opposite = { azimuth: (3 * Math.PI) / 4, polar: 2.2 };
    expect([sideFacing(opposite, "x"), sideFacing(opposite, "y"), sideFacing(opposite, "z")]).toEqual([-1, 1, -1]);
  });

  it("does not include the plane itself: a face that lies on it stays whole", () => {
    for (const hiddenSide of [1, -1] as const) {
      const plane = clippingPlane({ axis: "y", position: 12, hiddenSide }, 0.001);
      const distance = (y: number) => plane.distanceToPoint(new Vector3(500, y, -300));
      expect(distance(12)).toBeGreaterThan(0);
      expect(distance(12 + 0.01 * hiddenSide)).toBeLessThan(0);
      expect(distance(12 - 5 * hiddenSide)).toBeGreaterThan(0);
    }
  });
});

describe("the state of the section", () => {
  const section = () => useSection.getState().section;
  beforeEach(() => useSection.setState(useSection.getInitialState()));

  it("starts in the middle of the part, moves, turns over and closes", () => {
    const { cut, moveTo, flip, close } = useSection.getState();
    expect(section()).toBeNull();
    cut(part, "x");
    expect(section()).toEqual({ contentId: part.id, axis: "x", position: 100, hiddenSide: 1 });
    moveTo(72.5);
    flip();
    expect(section()).toMatchObject({ axis: "x", position: 72.5, hiddenSide: -1 });
    cut(part, "z");
    expect(section()).toMatchObject({ axis: "z", position: -5 });
    close();
    expect(section()).toBeNull();
  });

  it("starts on a round number", () => {
    useSection.getState().cut({ ...part, origin_mm: [45.3365, 0, 0] }, "x");
    expect(section()?.position).toBeCloseTo(45.3, 9);
  });
});

describe("what the mouse reaches", () => {
  const geometry = new BoxGeometry(20, 20, 20); // two triangles per face, +x first, then -x
  geometry.boundsTree = new MeshBVH(geometry, { indirect: true });
  const box = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }));
  const hiddenRight = clippingPlane({ axis: "x", position: 3, hiddenSide: 1 }, 0.001);
  const faceUnder = (from: [number, number, number], towards: [number, number, number], plane = hiddenRight) => {
    box.raycast = sectionRaycast(plane);
    const raycaster = new Raycaster(new Vector3(...from), new Vector3(...towards).normalize());
    raycaster.firstHitOnly = true;
    const hits = raycaster.intersectObject(box);
    expect([raycaster.near, raycaster.far]).toEqual([0, Infinity]);
    const [hit] = hits;
    if (!hit) return "nothing";
    return typeof hit.faceIndex === "number" ? Math.floor(hit.faceIndex / 2) : "cut matter";
  };

  it("is never on the hidden side", () => {
    expect(faceUnder([8, 1, 50], [0, 0, -1])).toBe("nothing");
    expect(faceUnder([2, 1, 50], [0, 0, -1])).toBe(4); // the face above, on the kept side
    expect(faceUnder([-50, 1, 2], [1, 0, 0])).toBe(1); // the left face, seen from the kept side
  });

  it("is not a face where matter was cut", () => {
    expect(faceUnder([50, 1, 2], [-1, 0, 0])).toBe("cut matter");
    expect(faceUnder([50, 1, 2], [-1, 0.05, 0.1])).toBe("cut matter");
  });

  it("goes through the hidden side to the faces behind", () => {
    // Over the edge of the hidden part, down to the top of the kept one.
    expect(faceUnder([50, 0, 50], [-52, 0, -40])).toBe(4);
  });

  it("includes a face that lies exactly on the plane", () => {
    const plane = clippingPlane({ axis: "x", position: 10, hiddenSide: 1 }, 0.001);
    expect(faceUnder([50, 1, 2], [-1, 0, 0], plane)).toBe(0);
  });
});
