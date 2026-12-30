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
  setController: (controller: CameraController | null) => void;
  setMode: (mode: NavigationMode) => void;
  setDisplayMode: (displayMode: DisplayMode) => void;
  toggleGrid: () => void;
  setGridSpacing: (gridSpacing: number) => void;
}

export const useViewer = create<ViewerState>()((set, get) => ({
  controller: null,
  mode: "select",
  displayMode: "shaded_edges",
  showGrid: true,
  gridSpacing: 10,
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
}));
