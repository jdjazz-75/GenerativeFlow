import { Line } from "@react-three/drei";

import { Label } from "./Label";
import type { ThemeColors } from "./themeColors";

const LENGTH = 34;

/** X, Y and Z directions of the part, in a corner of the view. */
export function AxisTriad({ colors }: { colors: ThemeColors }) {
  const axes = [
    { name: "X", end: [LENGTH, 0, 0], label: [LENGTH + 9, 0, 0], color: colors["axis-x"] },
    { name: "Y", end: [0, LENGTH, 0], label: [0, LENGTH + 9, 0], color: colors["axis-y"] },
    { name: "Z", end: [0, 0, LENGTH], label: [0, 0, LENGTH + 9], color: colors["axis-z"] },
  ] as const;
  return axes.map(({ name, end, label, color }) => (
    <group key={name}>
      <Line points={[[0, 0, 0], [...end]]} color={color} lineWidth={2.5} />
      <Label text={name} color={color} position={[...label]} height={17} />
    </group>
  ));
}
