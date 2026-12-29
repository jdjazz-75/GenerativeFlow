import { useMemo } from "react";
import { Color, Vector3 } from "three";

import { BEVEL, BEVEL_SHARPNESS, CUBE_SIZE, EDGE_SHARPNESS, FACE_ZONE } from "./cubeShape";
import type { Direction } from "./navigation";
import type { ThemeColors } from "./themeColors";

const vertexShader = /* glsl */ `
  varying vec3 vPoint;
  centroid varying vec3 vCovered;

  void main() {
    vPoint = position;
    vCovered = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform mat3 normalMatrix;
  uniform vec3 lightColor;
  uniform vec3 shadeColor;
  uniform vec3 accentColor;
  uniform vec3 zone;
  varying vec3 vPoint;
  // Same point, but never outside the cube: without it, specks appear along the outline of the cube.
  centroid varying vec3 vCovered;

  const vec3 LIGHT = normalize(vec3(-0.35, 0.75, 0.7));
  const float ZONE_ROUNDING = 3.0;

  // Side the surface looks to: the slope of the formula of toSurface(), in cubeShape.ts.
  vec3 surfaceNormal() {
    vec3 point = abs(vCovered) / HALF_SIZE;
    float edges = pow(dot(pow(point, vec3(EDGE_SHARPNESS)), vec3(1.0)), 1.0 / EDGE_SHARPNESS);
    float bevel = dot(point, vec3(1.0)) / BEVEL;
    vec3 slope = pow(point / edges, vec3(EDGE_SHARPNESS - 1.0)) + pow(bevel / edges, BEVEL_SHARPNESS - 1.0) / BEVEL;
    return normalize(sign(vCovered) * slope);
  }

  // Distance in pixels to the outline of the zone under the mouse, negative inside.
  float distanceToZone() {
    vec3 outside = mix(abs(vPoint) - FACE_ZONE, FACE_ZONE - vPoint * zone, abs(zone)) + ZONE_ROUNDING;
    float inside = min(max(outside.x, max(outside.y, outside.z)), 0.0);
    return length(max(outside, 0.0)) + inside - ZONE_ROUNDING;
  }

  void main() {
    vec3 side = surfaceNormal();
    vec3 normal = normalize(normalMatrix * side);

    // Soft light, fixed on screen, from the shade colour to the light colour.
    vec3 color = mix(shadeColor, lightColor, smoothstep(-0.7, 0.95, dot(normal, LIGHT)));

    // The rounded edges catch the light, and the outline darkens slightly.
    vec3 flatness = abs(side);
    float edge = 1.0 - smoothstep(0.86, 0.99, max(flatness.x, max(flatness.y, flatness.z)));
    float gleam = pow(max(dot(normal, normalize(LIGHT + vec3(0.0, 0.0, 1.0))), 0.0), 10.0);
    color = mix(color, vec3(1.0), GLEAM * edge * gleam);
    color = mix(color, shadeColor * 0.9, 0.8 * pow(1.0 - max(normal.z, 0.0), 3.0));

    // Zone under the mouse: a light tint that fades towards its middle, and a thin outline.
    if (dot(zone, zone) > 0.0) {
      float distance = distanceToZone();
      float pixels = -distance / fwidth(distance);
      float tint = mix(0.08, 0.3, exp(distance / 4.0));
      float outline = 0.7 * (1.0 - smoothstep(1.0, 2.0, pixels));
      color = mix(color, accentColor, max(tint, outline) * smoothstep(0.0, 1.0, pixels));
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

const defines = {
  HALF_SIZE: (CUBE_SIZE / 2).toFixed(1),
  FACE_ZONE: FACE_ZONE.toFixed(1),
  EDGE_SHARPNESS: EDGE_SHARPNESS.toFixed(1),
  BEVEL_SHARPNESS: BEVEL_SHARPNESS.toFixed(1),
  BEVEL: BEVEL.toFixed(3),
  GLEAM: "0.3",
};

/** Colours are mixed as in CSS, without going through linear light: the tints stay clear. */
const screenColor = (color: string) => ({ value: new Color(color).convertLinearToSRGB() });

const NOWHERE: Direction = [0, 0, 0];

/** Look of the view cube. `hovered` is the face, edge or corner under the mouse. */
export function CubeMaterial({ colors, hovered }: { colors: ThemeColors; hovered: Direction | null }) {
  const uniforms = useMemo(
    () => ({
      lightColor: screenColor(colors.cube),
      shadeColor: screenColor(colors["cube-shade"]),
      accentColor: screenColor(colors.accent),
      zone: { value: new Vector3() },
    }),
    [colors],
  );
  return (
    <shaderMaterial
      key={colors.cube}
      args={[{ uniforms, vertexShader, fragmentShader, defines }]}
      uniforms-zone-value={[...(hovered ?? NOWHERE)]}
    />
  );
}
