import { create } from "zustand";

interface PickState {
  /** Number of the range under the mouse, in the view or in a list. */
  hovered: number | null;
  selected: number | null;
  hover: (range: number | null) => void;
  select: (range: number | null) => void;
  reset: () => void;
}

/** What is pointed at in the 3D view, shared with the lists that show the same things. */
export const usePick = create<PickState>()((set) => ({
  hovered: null,
  selected: null,
  hover: (hovered) => set({ hovered }),
  select: (selected) => set({ selected }),
  reset: () => set({ hovered: null, selected: null }),
}));
