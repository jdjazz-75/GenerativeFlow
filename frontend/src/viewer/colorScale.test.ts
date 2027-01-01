import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { type ColorScale, colorsOf, gradientOf, SCALE_COLORS } from "./colorScale";
import type { ThemeColors } from "./themeColors";

/** As the page declares them. */
const colors = Object.fromEntries(
  [...readFileSync(join(import.meta.dirname, "../index.css"), "utf-8").matchAll(/--app-([\w-]+): (#[\da-f]{6});/g)]
    .reverse() // the light theme comes first: it wins here
    .map(([, name, color]) => [name, color]),
) as ThemeColors;

type Rgb = [number, number, number];

const hexOf = (rgb: readonly number[]) => `#${rgb.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
const rgbOf = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const linear = (part: number) => (part <= 0.04045 * 255 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4);

/** What people with each kind of sight receive (Machado, Oliveira and Fernandes, 2009, complete deficiency). */
const SIGHTS: Record<string, [Rgb, Rgb, Rgb]> = {
  usual: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/** OKLab: distances between two colours are close to what the eye sees. */
function seen(rgb: Rgb, sight = "usual"): Rgb {
  const light = rgb.map(linear);
  const [r = 0, g = 0, b = 0] = (SIGHTS[sight] ?? []).map((row) =>
    Math.min(1, Math.max(0, row.reduce((sum, part, index) => sum + part * (light[index] ?? 0), 0))),
  );
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const apart = (one: Rgb, other: Rgb, sight?: string) => {
  const [from, to] = [seen(one, sight), seen(other, sight)];
  return 100 * Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
};

const at = (scale: ColorScale, place: number): Rgb => {
  const index = Math.round(place * (SCALE_COLORS - 1));
  return [...colorsOf(scale, colors).slice(4 * index, 4 * index + 3)] as Rgb;
};
const places = (from: number, to: number) => Array.from({ length: 9 }, (_, index) => from + ((to - from) * index) / 8);

describe("the colours of the results", () => {
  it("go through those of the legend", () => {
    expect(hexOf(at("level", 0))).toBe(colors["level-0"]);
    expect(hexOf(at("level", 1))).toBe(colors["level-4"]);
    expect(hexOf(at("signed", 0))).toBe(colors["compression-4"]);
    expect(hexOf(at("signed", 1))).toBe(colors["tension-4"]);
    expect(gradientOf("level")).toMatch(
      /^linear-gradient\(to top, var\(--app-level-0\), .*var\(--app-level-4\)\) 0 0% \/ 100% 100% no-repeat$/,
    );
  });

  it("are cut in two halves in the legend when there are many: a longer gradient makes the page wait", () => {
    const [low = "", high = "", ...others] = gradientOf("signed").split(/, (?=linear)/);
    expect(others).toEqual([]);
    expect(low).toMatch(/^linear-gradient\(to top, var\(--app-compression-4\), .*var\(--app-neutral\)\) 0 100% \/ 100% 50% no-repeat$/);
    expect(high).toMatch(/^linear-gradient\(to top, var\(--app-neutral\), .*var\(--app-tension-4\)\) 0 0% \/ 100% 50% no-repeat$/);
  });

  it.each(Object.keys(SIGHTS))("are darker and darker as the values are stronger (%s)", (sight) => {
    const lightness = (scale: ColorScale, from: number, to: number) =>
      places(from, to).map((place) => seen(at(scale, place), sight)[0]);
    for (const shades of [lightness("level", 0, 1), lightness("signed", 0.5, 1), lightness("signed", 0.5, 0)]) {
      shades.slice(1).forEach((shade, index) => expect(shade).toBeLessThan((shades[index] ?? 0) - 0.03));
    }
  });

  it.each(Object.keys(SIGHTS))("tell tension from compression at the same strength (%s)", (sight) => {
    for (const strength of [0.125, 0.25, 0.375, 0.5]) {
      expect(apart(at("signed", 0.5 + strength), at("signed", 0.5 - strength), sight)).toBeGreaterThan(8);
    }
  });

  it("are not those of the zones", () => {
    for (const zone of ["preserved", "obstacle", "support", "load"] as const) {
      for (const scale of ["level", "signed"] as const) {
        for (const place of places(0, 1)) expect(apart(at(scale, place), rgbOf(colors[zone]))).toBeGreaterThan(8);
      }
    }
  });
});
