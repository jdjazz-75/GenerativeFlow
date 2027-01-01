import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

const SIZE = 64;

/** Slanted lines, as matter that is cut is drawn on a plan. They repeat `count` times on each side. */
export function hatchTexture(ground: string, line: string, count: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  context.fillStyle = ground;
  context.fillRect(0, 0, SIZE, SIZE);
  context.strokeStyle = line;
  context.lineWidth = SIZE / 8;
  context.beginPath();
  // The neighbours too: a line goes on through the corners of the tile.
  for (const shift of [-SIZE, 0, SIZE]) {
    context.moveTo(shift - SIZE, 2 * SIZE);
    context.lineTo(shift + 2 * SIZE, -SIZE);
  }
  context.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(count, count);
  texture.anisotropy = 8;
  return texture;
}
