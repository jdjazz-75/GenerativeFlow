import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import { DoubleSide, FrontSide, type Plane } from "three";

import { type ColorScale, SCALE_COLORS, scaleTexture } from "./colorScale";
import { HEADLIGHT } from "./light";
import type { ThemeColors } from "./themeColors";
import type { ValueGeometry } from "./valueGeometry";

/** A part coloured by what was computed at each of its points. */
export interface ShownValues {
  geometry: ValueGeometry;
  /** One for each point. */
  values: Float32Array;
  scale: ColorScale;
  /** The values at both ends of the scale. Those beyond take the last colour. */
  low: number;
  high: number;
}

const vertexShader = /* glsl */ `
  attribute float value;
  varying float vValue;
  varying vec3 vSide;
  #include <clipping_planes_pars_vertex>

  void main() {
    vValue = value;
    vSide = normalMatrix * normal;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D colors;
  uniform float low;
  uniform float high;
  uniform float opacity;
  varying float vValue;
  varying vec3 vSide;
  #include <clipping_planes_pars_fragment>

  void main() {
    #include <clipping_planes_fragment>
    // The value is mixed between the points, then given its colour. Mixing colours would invent others.
    float place = clamp((vValue - low) / (high - low), 0.0, 1.0);
    vec3 color = texture2D(colors, vec2((place * (COUNT - 1.0) + 0.5) / COUNT, 0.5)).rgb;
    // Just enough shade to see the shape: a dark side must not look like a strong value.
    vec3 side = normalize(gl_FrontFacing ? vSide : -vSide);
    gl_FragColor = vec4(color * mix(SHADE, 1.0, max(dot(side, normalize(LIGHT)), 0.0)), opacity);
  }
`;

const defines = {
  COUNT: SCALE_COLORS.toFixed(1),
  SHADE: "0.8",
  LIGHT: `vec3(${HEADLIGHT.from.map((part) => part.toFixed(2)).join(", ")})`,
};

interface ValueSurfaceProps {
  shown: ShownValues;
  colors: ThemeColors;
  plane: Plane | null;
  isTransparent: boolean;
}

export function ValueSurface({ shown, colors, plane, isTransparent }: ValueSurfaceProps) {
  const { geometry, values, scale, low, high } = shown;
  const invalidate = useThree((state) => state.invalidate);
  const texture = useMemo(() => scaleTexture(scale, colors), [scale, colors]);
  useEffect(() => () => texture.dispose(), [texture]);
  useLayoutEffect(() => {
    geometry.show(values);
    invalidate();
  }, [geometry, values, invalidate]);
  const shader = useMemo(
    () => ({
      uniforms: { colors: { value: null }, low: { value: 0 }, high: { value: 1 }, opacity: { value: 1 } },
      vertexShader,
      fragmentShader,
      defines,
      clipping: true,
    }),
    [],
  );
  return (
    <mesh geometry={geometry.surface} raycast={ignorePointer}>
      <shaderMaterial
        key={`${isTransparent} ${plane !== null}`} // three.js compiles some of these settings into the material
        args={[shader]}
        uniforms-colors-value={texture}
        uniforms-low-value={low}
        uniforms-high-value={high > low ? high : low + 1}
        uniforms-opacity-value={isTransparent ? 0.35 : 1}
        transparent={isTransparent}
        depthWrite={!isTransparent}
        side={isTransparent || plane ? DoubleSide : FrontSide}
        clippingPlanes={plane && [plane]}
        polygonOffset={!isTransparent} // leaves room for the edges, which lie exactly on the surface
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
    </mesh>
  );
}

function ignorePointer() {
  // The values are read elsewhere.
}
