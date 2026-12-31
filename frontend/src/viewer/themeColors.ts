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
