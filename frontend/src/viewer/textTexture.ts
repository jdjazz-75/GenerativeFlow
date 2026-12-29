import { CanvasTexture, SRGBColorSpace } from "three";

export interface TextTexture {
  texture: CanvasTexture;
  /** Width divided by height. */
  ratio: number;
}

const cache = new Map<string, TextTexture>();
const HEIGHT = 64;

/**
 * Text drawn with the system font. The usual 3D text components download their font from the
 * internet, and the application must work offline.
 */
export function textTexture(text: string, color: string, weight = 600): TextTexture {
  const key = `${weight}|${color}|${text}`;
  const known = cache.get(key);
  if (known) return known;

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  const font = `${weight} ${HEIGHT * 0.7}px "Segoe UI", system-ui, sans-serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 12;
  canvas.height = HEIGHT;
  context.font = font; // resizing a canvas resets its state
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, HEIGHT / 2 + 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const created = { texture, ratio: canvas.width / HEIGHT };
  cache.set(key, created);
  return created;
}
