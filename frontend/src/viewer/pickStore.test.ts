import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePick } from "./pickStore";

beforeEach(() => usePick.setState(usePick.getInitialState()));

describe("what is designated in the 3D view", () => {
  it("belongs to one content: another one starts empty", () => {
    const { hover, select } = usePick.getState();
    select("a", [1]);
    hover("a", [2]);
    expect(usePick.getState()).toMatchObject({ contentId: "a", selected: [1], hovered: [2] });
    hover("b", [3]);
    expect(usePick.getState()).toMatchObject({ contentId: "b", selected: [], hovered: [3] });
  });

  it("closes its menu when the selection or the content changes", () => {
    const { select, hover, clear, openMenu } = usePick.getState();
    const place = { x: 10, y: 20 };
    for (const change of [() => select("a", [2]), clear, () => hover("b", [])]) {
      select("a", [1]);
      openMenu(place);
      hover("a", [3]);
      expect(usePick.getState().menu).toEqual(place);
      change();
      expect(usePick.getState().menu).toBeNull();
    }
  });

  it("does not tell anything while the mouse stays on the same thing", () => {
    const { hover } = usePick.getState();
    hover("a", [2, 3]);
    const listener = vi.fn();
    const stop = usePick.subscribe(listener);
    hover("a", [2, 3]);
    expect(listener).not.toHaveBeenCalled();
    hover("a", []);
    expect(listener).toHaveBeenCalledOnce();
    stop();
  });
});
