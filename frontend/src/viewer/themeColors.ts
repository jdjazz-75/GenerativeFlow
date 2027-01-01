import { useSyncExternalStore } from "react";

const NAMES = [
  "cube",
  "cube-shade",
  "ink",
  "muted",
  "accent",
  "grid",
  "grid-major",
  "axis-x",
  "axis-y",
  "axis-z",
  "matter",
  "matter-hover",
  "cut",
  "edge",
  "preserved",
  "obstacle",
  "support",
  "load",
  "level-0",
  "level-1",
  "level-2",
  "level-3",
  "level-4",
  "neutral",
  "tension-1",
  "tension-2",
  "tension-3",
  "tension-4",
  "compression-1",
  "compression-2",
  "compression-3",
  "compression-4",
  "hatch",
  "hatch-line",
] as const;

export type ThemeColors = Record<(typeof NAMES)[number], string>;

let current: ThemeColors | null = null;

function read(): ThemeColors {
  if (!current) {
    const style = getComputedStyle(document.documentElement);
    const entries = NAMES.map((name) => [name, style.getPropertyValue(`--app-${name}`).trim()]);
    current = Object.fromEntries(entries) as ThemeColors;
  }
  return current;
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(() => {
    current = null;
    onChange();
  });
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Theme colours for WebGL, which cannot read CSS variables. */
export const useThemeColors = () => useSyncExternalStore(subscribe, read);
