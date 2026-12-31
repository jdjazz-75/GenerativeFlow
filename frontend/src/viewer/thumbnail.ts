import {
  AmbientLight,
  type Box3,
  Color,
  DirectionalLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

import { HEADLIGHT } from "./light";
import { type Direction, HOME_DIRECTION } from "./navigation";
import type { PartGeometry } from "./partGeometry";
import type { ThemeColors } from "./themeColors";

const WIDTH = 320;
const HEIGHT = 200;
/** The part fills the picture, but for a narrow border. */
const FILLED = 0.94;

/** Picture of the part alone, from the usual side. Nothing is drawn behind it: it suits both themes. */
export async function takePicture(renderer: WebGLRenderer, part: PartGeometry, colors: ThemeColors): Promise<Blob | null> {
  const matter = new MeshStandardMaterial({
    color: colors.matter,
    roughness: 0.75,
    metalness: 0,
    polygonOffset: true, // leaves room for the edges, as in the view
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const line = new LineBasicMaterial({ color: colors.edge });
  const camera = new PerspectiveCamera(35, WIDTH / HEIGHT);
  frameBox(camera, part.box(), HOME_DIRECTION);
  const direct = new DirectionalLight(undefined, HEADLIGHT.direct);
  direct.position.set(...HEADLIGHT.from).applyQuaternion(camera.quaternion);
  const scene = new Scene().add(
    new Mesh(part.surface, matter),
    new LineSegments(part.edges, line),
    new AmbientLight(undefined, HEADLIGHT.ambient),
    direct,
  );
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { samples: 4, colorSpace: SRGBColorSpace });
  const pixels = new Uint8ClampedArray(4 * WIDTH * HEIGHT);
  try {
    drawAside(renderer, target, scene, camera);
    await renderer.readRenderTargetPixelsAsync(target, 0, 0, WIDTH, HEIGHT, new Uint8Array(pixels.buffer));
  } finally {
    target.dispose();
    matter.dispose();
    line.dispose();
  }
  const upright = uprightPixels(pixels, WIDTH);
  return upright && toPng(new ImageData(upright, WIDTH));
}

/** The view on the screen does not change. */
function drawAside(renderer: WebGLRenderer, target: WebGLRenderTarget, scene: Scene, camera: PerspectiveCamera) {
  const [color, alpha] = [renderer.getClearColor(new Color()), renderer.getClearAlpha()];
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.setClearColor(color, alpha);
}

/** Look at the middle of a box from a direction, from just far enough to see all of it. */
export function frameBox(camera: PerspectiveCamera, box: Box3, direction: Direction) {
  const center = box.getCenter(new Vector3());
  const towards = new Vector3(...direction).normalize();
  camera.up.set(0, 0, 1);
  camera.position.copy(towards);
  camera.lookAt(0, 0, 0);
  const vertical = FILLED * Math.tan((camera.fov * Math.PI) / 360);
  const horizontal = vertical * camera.aspect;
  const toCamera = camera.quaternion.clone().invert();
  const corners = [box.min, box.max].flatMap(({ x }) =>
    [box.min, box.max].flatMap(({ y }) => [box.min, box.max].map(({ z }) => new Vector3(x, y, z))),
  );
  // A corner closer to the camera looks further from the middle.
  const distances = corners.map((corner) => {
    const { x, y, z } = corner.sub(center).applyQuaternion(toCamera);
    return Math.max(Math.abs(x) / horizontal, Math.abs(y) / vertical) + z;
  });
  const distance = Math.max(...distances);
  const depth = box.getSize(new Vector3()).length();
  camera.position.copy(center).addScaledVector(towards, distance);
  camera.near = Math.max(distance - depth, distance / 1000);
  camera.far = distance + depth;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

/**
 * WebGL gives the lowest line first, and the border of the part mixed with the black behind it. Null
 * when nothing was drawn: a graphics card that restarts must not leave an empty picture.
 */
export function uprightPixels(pixels: Uint8ClampedArray, width: number) {
  const line = 4 * width;
  const height = pixels.length / line;
  const upright = new Uint8ClampedArray(pixels.length);
  let isEmpty = true;
  for (let from = 0; from < pixels.length; from += 4) {
    const alpha = (pixels[from + 3] ?? 0) / 255;
    if (alpha === 0) continue;
    isEmpty = false;
    const row = Math.floor(from / line);
    const to = (height - 1 - row) * line + (from % line);
    // The mix was made on light, before it was turned into the values of a screen.
    const share = alpha ** (1 / 2.2);
    for (let i = 0; i < 3; i++) upright[to + i] = (pixels[from + i] ?? 0) / share;
    upright[to + 3] = 255 * alpha;
  }
  return isEmpty ? null : upright;
}

function toPng(image: ImageData): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [image.width, image.height];
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
