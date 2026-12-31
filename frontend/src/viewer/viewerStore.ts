import { create } from "zustand";

import type { CameraController } from "./cameraController";
import type { NavigationMode } from "./navigation";

export const DISPLAY_MODES = ["shaded_edges", "shaded", "transparent"] as const;

export type DisplayMode = (typeof DISPLAY_MODES)[number];

interface ViewerState {
  /** Null while the 3D view is not available. */
  controller: CameraController | null;
  mode: NavigationMode;
  displayMode: DisplayMode;
  showGrid: boolean;
  gridSpacing: number;
  /** The mouse is on a handle, which is always in front of the part. */
  isOnHandle: boolean;
  setController: (controller: CameraController | null) => void;
  setMode: (mode: NavigationMode) => void;
  setDisplayMode: (displayMode: DisplayMode) => void;
  toggleGrid: () => void;
  setGridSpacing: (gridSpacing: number) => void;
  setOnHandle: (isOnHandle: boolean) => void;
}

export const useViewer = create<ViewerState>()((set, get) => ({
  controller: null,
  mode: "select",
  displayMode: "shaded_edges",
  showGrid: true,
  gridSpacing: 10,
  isOnHandle: false,
  setController: (controller) => {
    controller?.setMode(get().mode);
    set({ controller });
  },
  setMode: (mode) => {
    get().controller?.setMode(mode);
    set({ mode });
  },
  setDisplayMode: (displayMode) => set({ displayMode }),
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setGridSpacing: (gridSpacing) => set({ gridSpacing }),
  setOnHandle: (isOnHandle) => set((state) => (state.isOnHandle === isOnHandle ? state : { isOnHandle })),
}));

/** What the mouse does in the view is about the part: neither a navigation, nor a handle. */
export function isPicking() {
  const { mode, isOnHandle } = useViewer.getState();
  return mode === "select" && !isOnHandle;
}
