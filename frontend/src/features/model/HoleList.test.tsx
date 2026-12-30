import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import type { Hole, Part } from "@/lib/api/client";
import { examplePart as part } from "@/test/parts";
import { usePick } from "@/viewer/pickStore";

import { HoleList } from "./HoleList";

const selected = () => usePick.getState().selected;
const inView = (...faces: number[]) => act(() => usePick.getState().select(part.id, faces));
const group = (name: RegExp) => screen.getByRole("button", { name });
const hole = (number: number) => screen.getByRole("button", { name: new RegExp(`^Perçage ${number}\\b`) });

beforeEach(() => {
  usePick.setState(usePick.getInitialState());
  Element.prototype.scrollIntoView = vi.fn();
});

describe("list of the holes", () => {
  it("groups them by diameter, with their number", () => {
    render(<HoleList part={part} />);
    expect(screen.getByRole("heading")).toHaveTextContent("Perçages (4)");
    expect(group(/^Ø 3 mm/)).toHaveTextContent("× 1");
    expect(group(/^Ø 5 mm/)).toHaveTextContent("× 3");
    expect(hole(1)).toHaveTextContent("8 mm");
  });

  it("says that there is none", () => {
    render(<HoleList part={{ ...part, holes: [] }} />);
    expect(screen.getByText(/Aucun perçage/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("selects a hole or a whole group, with Ctrl too", async () => {
    render(<HoleList part={part} />);
    const user = userEvent.setup();
    await user.click(hole(2));
    expect(selected()).toEqual([4, 5]);
    await user.click(group(/^Ø 5 mm/));
    expect(selected()).toEqual([4, 5, 6, 7]);
    await user.keyboard("{Control>}");
    await user.click(hole(1));
    await user.click(hole(2));
    expect(selected()).toEqual([6, 7, 3]);
  });

  it("follows the selection and the mouse of the 3D view", () => {
    render(<HoleList part={part} />);
    inView(4, 5);
    expect(hole(2)).toHaveAttribute("aria-pressed", "true");
    expect(hole(3)).toHaveAttribute("aria-pressed", "false");
    expect(group(/^Ø 5 mm/)).toHaveAttribute("aria-pressed", "mixed");
    inView(4, 5, 6, 7);
    expect(group(/^Ø 5 mm/)).toHaveAttribute("aria-pressed", "true");
    act(() => usePick.getState().hover(part.id, [6]));
    expect(hole(3)).toHaveAttribute("data-hovered", "true");
    expect(hole(2)).toHaveAttribute("data-hovered", "false");
  });

  it("shows in the view the hole under the mouse", async () => {
    render(<HoleList part={part} />);
    const user = userEvent.setup();
    await user.hover(hole(2));
    expect(usePick.getState().hovered).toEqual([4, 5]);
    await user.unhover(hole(2));
    expect(usePick.getState().hovered).toEqual([]);
  });

  it("keeps a long group closed, until one of its holes is designated in the view", async () => {
    const model = part.holes[2] as Hole;
    const holes = Array.from({ length: 40 }, (_, index) => ({ ...model, faces: [index] }));
    const plate: Part = { ...part, holes, faces: holes.map(() => part.faces[6] as Part["faces"][number]) };
    render(<HoleList part={plate} />);
    const rows = () => screen.queryAllByRole("button", { name: /^Perçage/ });
    expect(rows()).toHaveLength(0);
    inView(12);
    expect(hole(13)).toHaveAttribute("aria-pressed", "true");
    expect(rows()).toHaveLength(40);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Masquer/ }));
    expect(rows()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /^Voir/ }));
    expect(rows()).toHaveLength(40);
  });
});
