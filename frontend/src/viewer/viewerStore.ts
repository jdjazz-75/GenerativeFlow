import { create } from "zustand";

import type { CameraController } from "./cameraController";
import type { NavigationMode } from "./navigation";

interface ViewerState {
  /** Null while the 3D view is not available. */
  controller: CameraController | null;
  mode: NavigationMode;
  showGrid: boolean;
  gridSpacing: number;
  setController: (controller: CameraController | null) => void;
  setMode: (mode: NavigationMode) => void;
  toggleGrid: () => void;
  setGridSpacing: (gridSpacing: number) => void;
}

export const useViewer = create<ViewerState>()((set, get) => ({
  controller: null,
  mode: "select",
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
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setGridSpacing: (gridSpacing) => set({ gridSpacing }),
}));
