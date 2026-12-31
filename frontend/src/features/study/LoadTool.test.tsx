import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { choose, currentStudy, load, openStudy, simpleStudy } from "@/test/studies";

import { ToolPanel } from "./ToolPanel";

const force = () => screen.getByRole("textbox", { name: "Force totale" });
const component = (axis: string) => screen.getByRole("textbox", { name: axis });
const direction = () => within(screen.getByRole("radiogroup", { name: "Direction" }));
const radio = (name: string) => screen.getByRole("radio", { name });
const ok = () => screen.getByRole("button", { name: "OK" });
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const select = (...faces: number[]) => act(() => choose(...faces));
const loads = () => currentStudy().load_cases[0]?.loads;
const written = (text: string) => screen.queryByText(text);

const open = (id?: string) => {
  const { openTool, edit } = useStudyStore.getState();
  if (id === undefined) openTool(part, "load");
  else edit(part, id);
  render(<ToolPanel part={part} />);
};

beforeEach(() => {
  openStudy();
  usePreferences.setState(usePreferences.getInitialState(), true);
});

describe("the load tool", () => {
  it("puts 10 kg on a face with a few keys", async () => {
    choose(0);
    open();
    await userEvent.type(force(), "10{Enter}");
    expect(loads()).toMatchObject([{ number: 1, faces: [0], force_n: 98.1, direction: load.direction }]);
    expect(useProject.getState().past).toHaveLength(1);
  });

  it("keeps the keyboard in the force while the faces are being chosen, until it is typed", async () => {
    open();
    expect(force()).toHaveFocus();
    act(() => force().blur()); // what a click in the 3D view does
    select(0);
    expect(force()).toHaveFocus();
    await userEvent.keyboard("12");
    expect(force()).toHaveValue("12");
    act(() => force().blur());
    select(0, 6);
    expect(force()).not.toHaveFocus();
  });

  it("gives the same load in N or in kg, and changing the unit changes no study", async () => {
    openStudy(simpleStudy);
    open("weight");
    expect(force()).toHaveValue("10");
    await userEvent.click(radio("N"));
    expect(force()).toHaveValue("98,1");
    expect(currentStudy()).toEqual(simpleStudy);
    await userEvent.clear(force());
    await userEvent.type(force(), "98.1{Enter}");
    expect(currentStudy()).toEqual(simpleStudy);
    expect(useProject.getState().past).toEqual([]);
    expect(usePreferences.getState().preferences.force_unit).toBe("N");
  });

  it("refuses a force beside its field", async () => {
    choose(0);
    open();
    expect(force()).not.toBeInvalid();
    for (const [text, reason] of [
      ["0", /plus grande que 0.*« Inverser »/],
      ["-3", /plus grande que 0/],
      ["1e9", /ne peut pas dépasser 101.936 kg/],
      ["dix", /Écrivez un nombre/],
    ] as const) {
      await userEvent.clear(force());
      await userEvent.type(force(), text);
      expect(force(), text).toBeInvalid();
      expect(force()).toHaveAccessibleDescription(reason);
      expect(ok()).toHaveAttribute("aria-disabled", "true");
    }
  });

  it("says that the force is the total, and thinks of accidents", () => {
    open();
    expect(screen.getByText(/répartie sur l'ensemble des faces choisies/)).toBeVisible();
    expect(
      screen.getByText(
        "Pensez aux efforts accidentels : une pièce optimisée pour une seule direction est fragile dans les autres.",
      ),
    ).toBeVisible();
    expect(screen.getByText(/1 kg = 9,81 N/)).toBeVisible();
  });

  it("follows the axis of a hole, and tells which way it goes", async () => {
    choose(6);
    open();
    expect(direction().getByRole("radio", { name: "Dans l'axe du perçage" })).toBeChecked();
    expect(written("L'effort va vers +Z.")).toBeVisible();
    await click("Inverser");
    expect(written("L'effort va vers −Z.")).toBeVisible();
    await userEvent.click(radio("Selon Y"));
    expect(written("L'effort va vers −Y.")).toBeVisible();
    select(0);
    await userEvent.click(radio("Perpendiculaire à la face"));
    expect(written("L'effort tire sur la face.")).toBeVisible();
    await click("Inverser");
    expect(written("L'effort appuie sur la face.")).toBeVisible();
  });

  it("explains why faces that do not look the same way need another direction", async () => {
    choose(0, 6);
    open();
    await userEvent.type(force(), "1");
    const perpendicular = radio("Perpendiculaire à la face");
    expect(perpendicular).toBeDisabled();
    expect(perpendicular).toHaveAccessibleDescription(/n'ont pas la même orientation.*un effort par face/);
    expect(ok()).toHaveAttribute("aria-disabled", "true");
    select(2);
    expect(perpendicular).toHaveAccessibleDescription(/^Ni plane, ni un perçage/);
    await userEvent.click(radio("Selon X"));
    await userEvent.keyboard("{Enter}");
    expect(loads()).toMatchObject([{ faces: [2], direction: { kind: "x", vector: null, is_reversed: false } }]);
  });

  it("starts a free vector from the current direction, and refuses a null one", async () => {
    choose(0);
    open();
    await userEvent.type(force(), "1");
    await userEvent.click(radio("Vecteur libre"));
    expect([component("X"), component("Y"), component("Z")].map((field) => (field as HTMLInputElement).value)).toEqual([
      "0",
      "0",
      "-1",
    ]);
    await userEvent.clear(component("Z"));
    await userEvent.type(component("Z"), "0");
    expect(screen.getAllByText(/Ce vecteur est nul/)).not.toHaveLength(0);
    expect(ok()).toHaveAttribute("aria-disabled", "true");
    await userEvent.clear(component("X"));
    await userEvent.type(component("X"), "0,5{Enter}");
    expect(loads()).toMatchObject([{ direction: { kind: "vector", vector: [0.5, 0, 0] } }]);
  });
});
