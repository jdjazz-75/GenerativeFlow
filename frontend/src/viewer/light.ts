/** Light held next to the camera, so that no visible face is ever black. */
export const HEADLIGHT = {
  ambient: 1.3,
  direct: 2.4,
  /** Where it stands, seen from the camera. */
  from: [-0.4, 0.5, 1],
} as const;
