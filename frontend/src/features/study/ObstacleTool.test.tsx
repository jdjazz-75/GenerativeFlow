import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { box, choose, chosen, currentStudy, cylinder, openStudy, simpleStudy } from "@/test/studies";

import { StudyTools } from "./StudyTools";
import { ToolPanel } from "./ToolPanel";

const ok = () => screen.getByRole("button", { name: "OK" });
const reason = () => screen.getAllByRole("status").at(-1)?.textContent;
const select = (...faces: number[]) => act(() => choose(...faces));
const field = (name: string, inside?: string) =>
  (inside ? within(screen.getByRole("group", { name: inside })) : screen).getByRole("textbox", { name });
const shape = (name: string) => screen.getByRole("radio", { name });
const tool = () => useStudyStore.getState().tool;
const obstacles = () => currentStudy().obstacles;

const open = (id?: string, shown = part) => {
  const { openTool, edit } = useStudyStore.getState();
  if (id === undefined) openTool(shown, "obstacle");
  else edit(shown, id);
  render(<ToolPanel part={shown} />);
};

async function write(target: HTMLElement, text: string) {
  await userEvent.clear(target);
  await userEvent.type(target, text);
}

beforeEach(() => openStudy(simpleStudy));

describe("a cylinder to keep empty", () => {
  it("says that a hole needs nothing, then asks for one", async () => {
    open();
    expect(screen.getByRole("region", { name: "Nouvelle zone interdite" })).toHaveTextContent("Un perçage reste toujours vide");
    expect(reason()).toBe("Choisissez un perçage.");
    expect(screen.queryByRole("textbox")).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(obstacles()).toEqual([]);

    select(4, 5);
    expect(screen.getByRole("region", { name: "Perçage" })).toHaveTextContent("Perçage 2, Ø 5 mm");
    expect(field("Diamètre")).toHaveValue("10");
    expect(field("Longueur")).toHaveValue("10");
    expect(field("Distance du bord du perçage")).toHaveValue("0");
    await userEvent.keyboard("{Enter}");
    expect(obstacles()).toMatchObject([{ number: 1, shape: "cylinder", hole_faces: [4, 5], diameter_mm: 10, length_mm: 10 }]);
    expect(useProject.getState().past).toHaveLength(1);
    expect(chosen()).toEqual([]);
  });

  it("follows the hole until its size is written", async () => {
    select(4, 5);
    open();
    select(3);
    expect(field("Diamètre")).toHaveValue("6");
    await write(field("Diamètre"), "7,5");
    select(4, 5);
    expect(field("Diamètre")).toHaveValue("7,5");
    expect(field("Longueur")).toHaveValue("10");
  });

  it("goes to the other side and comes back", async () => {
    select(4, 5);
    open();
    const flip = () => userEvent.click(screen.getByRole("button", { name: "Mettre de l'autre côté" }));
    await flip();
    await userEvent.click(ok());
    expect(obstacles()).toMatchObject([{ is_other_side: true }]);
    act(() => useStudyStore.getState().edit(part, obstacles()[0]?.id ?? ""));
    await flip();
    await userEvent.click(ok());
    expect(obstacles()).toMatchObject([{ is_other_side: false }]);
  });

  it("refuses more than one hole, and what cannot be a size or a place", async () => {
    select(4, 5, 6);
    open();
    expect(screen.getByRole("region", { name: "Perçage" })).toHaveTextContent("Choisissez un seul perçage");
    expect(ok()).toHaveAttribute("aria-disabled", "true");
    select(6);
    for (const [name, wrong, usual] of [
      ["Diamètre", ["0", "-1", "", "abc"], "10"],
      ["Longueur", ["0", "-1", "", "1e9"], "10"],
      ["Distance du bord du perçage", ["", "abc", "1e9"], "-2"],
    ] as const) {
      for (const text of wrong) {
        await write(field(name), text || " ");
        expect(field(name), `${name} ${text}`).toBeInvalid();
        expect(ok()).toHaveAttribute("aria-disabled", "true");
      }
      await write(field(name), usual);
      expect(field(name)).toBeValid();
    }
    await userEvent.click(ok());
    expect(obstacles()).toMatchObject([{ hole_faces: [6], offset_mm: -2 }]);
  });

  it("is not offered for a part without any hole", () => {
    open(undefined, { ...part, holes: [] });
    expect(shape("Cylindre")).toBeDisabled();
    expect(screen.getByText("Cette pièce n'a aucun perçage.")).toBeVisible();
    expect(shape("Boîte")).toBeChecked();
    expect(ok()).toHaveAttribute("aria-disabled", "false");
  });
});

describe("a box to keep empty", () => {
  it("is ready as soon as it is chosen, and set with the keyboard", async () => {
    open();
    await userEvent.click(shape("Boîte"));
    expect(field("X", "Dimensions (mm)")).toHaveValue("20");
    await write(field("Y", "Dimensions (mm)"), "12,5");
    await write(field("Z", "Position du centre (mm)"), "-4");
    await userEvent.keyboard("{Enter}");
    expect(obstacles()).toMatchObject([{ number: 1, shape: "box", center_mm: [60, 0, -4], size_mm: [20, 12.5, 20] }]);
  });

  it("refuses a dimension that is null, and says so next to it", async () => {
    open();
    await userEvent.click(shape("Boîte"));
    await write(field("Y", "Dimensions (mm)"), "0");
    expect(screen.getByRole("group", { name: "Dimensions (mm)" })).toHaveAccessibleDescription(/plus grande que 0/);
    expect(ok()).toHaveAttribute("aria-disabled", "true");
  });

  it("shows what a handle does, and several of them make a single change", async () => {
    openStudy({ ...simpleStudy, obstacles: [box] });
    open("tool");
    expect(screen.getByRole("radio", { name: "Déplacer" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Redimensionner" }));
    expect(tool()).toMatchObject({ handles: "resize" });
    const { change } = useStudyStore.getState();
    act(() => change({ size: [{ typed: null, value: 33.3 }, { typed: null, value: 10 }, { typed: null, value: 10 }] }));
    act(() => change({ center: [{ typed: null, value: 1 }, { typed: null, value: 2 }, { typed: null, value: 3 }] }));
    expect(field("X", "Dimensions (mm)")).toHaveValue("33,3");
    expect(field("Y", "Position du centre (mm)")).toHaveValue("2");
    await userEvent.click(ok());
    expect(obstacles()).toEqual([{ ...box, size_mm: [33.3, 10, 10], center_mm: [1, 2, 3] }]);
    expect(useProject.getState().past).toHaveLength(1);
  });
});

describe("an obstacle that exists", () => {
  beforeEach(() => openStudy({ ...simpleStudy, obstacles: [cylinder, { ...box, number: 2 }] }));

  it("opens with its values, and is no change when nothing was touched", async () => {
    open("screw");
    expect(screen.getByRole("region", { name: "Zone interdite 1" })).toBeVisible();
    expect(chosen()).toEqual([4, 5]);
    expect(field("Diamètre")).toHaveValue("12");
    await userEvent.click(ok());
    expect(obstacles()).toEqual([cylinder, { ...box, number: 2 }]);
    expect(useProject.getState().past).toEqual([]);
  });

  it("gives the selection back when it is given up", async () => {
    select(0);
    open("tool");
    expect(chosen()).toEqual([]);
    await userEvent.keyboard("{Escape}");
    expect(chosen()).toEqual([0]);
  });

  it("changes shape without changing its name", async () => {
    open("screw");
    await userEvent.click(shape("Boîte"));
    await userEvent.click(ok());
    expect(obstacles()[0]).toEqual({ id: "screw", number: 1, shape: "box", center_mm: [60, 0, 0], size_mm: [20, 20, 20] });
  });
});

it("the ribbon opens the tool, and gives it up", async () => {
  render(<StudyTools part={part} />);
  const button = screen.getByRole("button", { name: "Zone interdite" });
  await userEvent.click(button);
  expect(tool()?.kind).toBe("obstacle");
  expect(button).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(button);
  expect(tool()).toBeNull();
});
