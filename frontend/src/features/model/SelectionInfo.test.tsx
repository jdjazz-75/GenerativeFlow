import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { examplePart as part } from "@/test/parts";
import { usePick } from "@/viewer/pickStore";

import { SelectionInfo } from "./SelectionInfo";
import { SelectionMenu } from "./SelectionMenu";

const select = (...faces: number[]) => act(() => usePick.getState().select(part.id, faces));
const facts = () =>
  Object.fromEntries(screen.getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]));

beforeEach(() => {
  usePick.setState(usePick.getInitialState());
  render(
    <>
      <SelectionInfo part={part} />
      <SelectionMenu part={part} />
    </>,
  );
});

describe("description of what is selected", () => {
  it("says how to select while nothing is", () => {
    expect(screen.getByText(/Ctrl \+ clic/)).toBeInTheDocument();
    expect(screen.queryByRole("term")).toBeNull();
  });

  it("gives the kind and the area of a face", () => {
    select(0);
    expect(facts()).toEqual({ Type: "Plan", Aire: expect.stringMatching(/^1\s000 mm²$/) as string });
    select(1);
    expect(facts()).toEqual({ Type: "Cylindre", Aire: "20,5 mm²" });
    select(2);
    expect(facts()).toEqual({ Type: "Autre", Aire: "3 mm²" });
  });

  it("gives the diameter of a hole, cut in two or not", () => {
    select(4, 5);
    expect(facts()).toEqual({ Type: "Perçage", Diamètre: "5 mm", Longueur: "20 mm", Aire: "314,16 mm²" });
    select(7);
    expect(facts()).toMatchObject({ Type: "Perçage", Diamètre: "5,004 mm" });
  });

  it("counts several items and adds their areas", () => {
    select(0, 4, 5);
    expect(facts()).toEqual({ Éléments: "2", "Aire totale": expect.stringMatching(/^1\s314,16 mm²$/) as string });
  });

  it("ignores what was selected in another part", () => {
    act(() => usePick.getState().select("previous", [0]));
    expect(screen.queryByRole("term")).toBeNull();
  });
});

const similar = () => screen.getByRole("button", { name: "Sélectionner les semblables" });
const tangent = () => screen.getByRole("button", { name: "Étendre aux faces tangentes" });
const selected = () => usePick.getState().selected;

describe("extension of the selection", () => {
  it("adds the similar holes, then has nothing left to add", async () => {
    select(6);
    await userEvent.click(similar());
    expect(selected()).toEqual([6, 4, 5, 7]);
    expect(similar()).toHaveAttribute("aria-disabled", "true");
  });

  it("adds the tangent faces", async () => {
    select(0);
    await userEvent.click(tangent());
    expect(selected()).toEqual([0, 1, 2, 4, 5]);
  });

  it("greys an action and says why, without changing the selection", async () => {
    const user = userEvent.setup();
    await user.hover(similar());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Sélectionnez d'abord un perçage.");
    await user.hover(tangent());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Sélectionnez d'abord une face ou un perçage.");
    select(3);
    await user.click(similar());
    await user.click(tangent());
    expect(selected()).toEqual([3]);
    await user.hover(similar());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Aucun autre perçage n'a ce diamètre.");
    await user.hover(tangent());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Aucune autre face ne prolonge la sélection");
  });

  it("offers the same actions in a menu, where the view asks for it", async () => {
    expect(screen.queryByRole("menu")).toBeNull();
    select(0);
    act(() => usePick.getState().openMenu({ x: 10, y: 10 }));
    const [first, second] = screen.getAllByRole("menuitem");
    expect(first).toHaveTextContent("Sélectionnez d'abord un perçage.");
    await userEvent.click(second as HTMLElement);
    expect(selected()).toEqual([0, 1, 2, 4, 5]);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
