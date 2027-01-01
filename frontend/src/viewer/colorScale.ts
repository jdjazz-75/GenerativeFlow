import { Color, DataTexture, LinearFilter } from "three";

import type { ThemeColors } from "./themeColors";

/** From the lowest value to the highest. `signed` has zero in its middle. */
const STOPS = {
  level: ["level-0", "level-1", "level-2", "level-3", "level-4"],
  signed: [
    "compression-4",
    "compression-3",
    "compression-2",
    "compression-1",
    "neutral",
    "tension-1",
    "tension-2",
    "tension-3",
    "tension-4",
  ],
} as const satisfies Record<string, readonly (keyof ThemeColors)[]>;

export type ColorScale = keyof typeof STOPS;

/** Edge prepares a program of its own for a gradient of more than eight colours: up to 0.4 s, the first time. */
const MOST_STOPS = 5;

/** Background of the legend: the same colours as on the part, the highest value at the top. */
export function gradientOf(scale: ColorScale): string {
  const colors = STOPS[scale].map((name) => `var(--app-${name})`);
  const parts = (colors.length - 1) / (MOST_STOPS - 1);
  return Array.from({ length: parts }, (_, part) => {
    const first = part * (MOST_STOPS - 1);
    const place = parts > 1 ? 100 - (100 * part) / (parts - 1) : 0;
    return `linear-gradient(to top, ${colors.slice(first, first + MOST_STOPS).join(", ")}) 0 ${place}% / 100% ${100 / parts}% no-repeat`;
  }).join(", ");
}

/** Number of colours sent to the graphics card, which mixes them. */
export const SCALE_COLORS = 256;

/** Red, green, blue and opacity of each colour, mixed as the browser does in the legend. */
export function colorsOf(scale: ColorScale, colors: ThemeColors): Uint8Array {
  const stops = STOPS[scale].map((name) => new Color(colors[name]).convertLinearToSRGB());
  const mixed = new Color();
  const data = new Uint8Array(4 * SCALE_COLORS);
  for (let index = 0; index < SCALE_COLORS; index++) {
    const place = (index / (SCALE_COLORS - 1)) * (stops.length - 1);
    const before = Math.min(Math.floor(place), stops.length - 2);
    const [from, to] = [stops[before], stops[before + 1]];
    if (from && to) mixed.lerpColors(from, to, place - before);
    data.set([...mixed.toArray().map((part) => Math.round(255 * part)), 255], 4 * index);
  }
  return data;
}

export function scaleTexture(scale: ColorScale, colors: ThemeColors): DataTexture {
  const texture = new DataTexture(colorsOf(scale, colors), SCALE_COLORS, 1);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
