import { create } from "zustand";

/** Numbers of ranges of the content: faces of the part, or solids to choose from. */
type Ranges = readonly number[];

const NOTHING: Ranges = [];

/** In the window, in pixels. */
interface Place {
  x: number;
  y: number;
}

interface PickState {
  /** The part or the choice that the numbers belong to. Another content starts with nothing selected. */
  contentId: string | null;
  /** Under the mouse, in the view or in a list. */
  hovered: Ranges;
  selected: Ranges;
  /** Where the right button asked what can be done with the selection. Closed as soon as it changes. */
  menu: Place | null;
  hover: (contentId: string, ranges: Ranges) => void;
  select: (contentId: string, ranges: Ranges) => void;
  clear: () => void;
  openMenu: (place: Place) => void;
  closeMenu: () => void;
}

const isSame = (a: Ranges, b: Ranges) => a.length === b.length && a.every((range, index) => range === b[index]);

/** What is designated in the 3D view, shared with the panels that show the same things. */
export const usePick = create<PickState>()((set) => ({
  contentId: null,
  hovered: NOTHING,
  selected: NOTHING,
  menu: null,
  hover: (contentId, hovered) =>
    set((state) => {
      if (state.contentId !== contentId) return { contentId, hovered, selected: NOTHING, menu: null };
      return isSame(state.hovered, hovered) ? state : { hovered }; // called for each move of the mouse
    }),
  select: (contentId, selected) =>
    set((state) => ({
      contentId,
      selected,
      hovered: state.contentId === contentId ? state.hovered : NOTHING,
      menu: null,
    })),
  clear: () => set({ selected: NOTHING, menu: null }),
  openMenu: (menu) => set({ menu }),
  closeMenu: () => set({ menu: null }),
}));

export const useHovered = (contentId: string) =>
  usePick((state) => (state.contentId === contentId ? state.hovered : NOTHING));

export const useSelected = (contentId: string) =>
  usePick((state) => (state.contentId === contentId ? state.selected : NOTHING));
