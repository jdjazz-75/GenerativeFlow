import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { examplePart as part } from "@/test/parts";
import { usePick } from "@/viewer/pickStore";

import { SelectionInfo } from "./SelectionInfo";

const select = (...faces: number[]) => act(() => usePick.getState().select(part.id, faces));
const facts = () =>
  Object.fromEntries(screen.getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]));

beforeEach(() => {
  usePick.setState(usePick.getInitialState());
  render(<SelectionInfo part={part} />);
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
