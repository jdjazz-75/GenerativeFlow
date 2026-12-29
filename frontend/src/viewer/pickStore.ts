import { create } from "zustand";

/** Numbers of ranges of the content: faces of the part, or solids to choose from. */
type Ranges = readonly number[];

const NOTHING: Ranges = [];

interface PickState {
  /** The part or the choice that the numbers belong to. Another content starts with nothing selected. */
  contentId: string | null;
  /** Under the mouse, in the view or in a list. */
  hovered: Ranges;
  selected: Ranges;
  hover: (contentId: string, ranges: Ranges) => void;
  select: (contentId: string, ranges: Ranges) => void;
  clear: () => void;
}

const isSame = (a: Ranges, b: Ranges) => a.length === b.length && a.every((range, index) => range === b[index]);

/** What is designated in the 3D view, shared with the panels that show the same things. */
export const usePick = create<PickState>()((set) => ({
  contentId: null,
  hovered: NOTHING,
  selected: NOTHING,
  hover: (contentId, hovered) =>
    set((state) => {
      if (state.contentId !== contentId) return { contentId, hovered, selected: NOTHING };
      return isSame(state.hovered, hovered) ? state : { hovered }; // called for each move of the mouse
    }),
  select: (contentId, selected) =>
    set((state) => ({ contentId, selected, hovered: state.contentId === contentId ? state.hovered : NOTHING })),
  clear: () => set({ selected: NOTHING }),
}));

export const useHovered = (contentId: string) =>
  usePick((state) => (state.contentId === contentId ? state.hovered : NOTHING));

export const useSelected = (contentId: string) =>
  usePick((state) => (state.contentId === contentId ? state.selected : NOTHING));
