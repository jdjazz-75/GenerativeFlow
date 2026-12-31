import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { currentStudy, openStudy, twoCases } from "@/test/studies";

import { ToolPanel } from "./ToolPanel";

const name = () => screen.getByRole("textbox", { name: "Nom" });
const weight = () => screen.getByRole("textbox", { name: "Importance" });
const ok = () => screen.getByRole("button", { name: "OK" });
const write = async (field: HTMLElement, text: string) => {
  await userEvent.clear(field);
  if (text) await userEvent.type(field, text);
};

const open = (id?: string) => {
  const { openTool, edit } = useStudyStore.getState();
  if (id === undefined) openTool(part, "load_case");
  else edit(part, id);
  render(<ToolPanel part={part} />);
};

beforeEach(() => openStudy(twoCases));

describe("the load case tool", () => {
  it("creates a case with a few keys", async () => {
    open();
    expect(screen.getByRole("region", { name: "Nouveau cas de charge" })).toBeVisible();
    expect(name()).toHaveFocus();
    expect(name()).toHaveValue("Cas 3");
    expect(weight()).toHaveValue("1");
    await userEvent.keyboard("Serrage{Enter}"); // its usual name is selected, and replaced
    expect(currentStudy().load_cases[2]).toMatchObject({ name: "Serrage", weight: 1, loads: [] });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("changes the name and the importance", async () => {
    open("shock");
    expect(screen.getByRole("region", { name: "Choc latéral" })).toBeVisible();
    expect(name()).toHaveValue("Choc latéral");
    expect(weight()).toHaveValue("2");
    await write(weight(), "0,5{Enter}");
    expect(currentStudy().load_cases[1]).toMatchObject({ name: "Choc latéral", weight: 0.5 });
  });

  it("follows the language until a name is chosen", async () => {
    open("case");
    await write(name(), "Poids");
    await write(name(), "Cas 1");
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().load_cases[0]?.name).toBeNull();
  });

  it("says what the importance changes, and what it does not", () => {
    open();
    expect(screen.getByText(/un cas à 2 compte deux fois plus qu'un cas à 1/)).toBeVisible();
    expect(screen.getByText(/ne change ni les efforts, ni la vérification de la résistance/)).toBeVisible();
    expect(screen.getByText(/agissent ensemble/)).toBeVisible();
  });

  it("refuses a name or an importance beside its field", async () => {
    open("shock");
    await write(name(), "");
    expect(name()).toHaveAccessibleDescription("Donnez un nom à ce cas.");
    await write(name(), "CAS 1");
    expect(name()).toHaveAccessibleDescription("Un autre cas s'appelle déjà « Cas 1 ».");
    expect(ok()).toHaveAttribute("aria-disabled", "true");
    await write(name(), "Choc");
    await write(weight(), "11");
    expect(weight()).toHaveAccessibleDescription(/entre 0,1 et 10/);
    await userEvent.keyboard("{Enter}");
    expect(currentStudy()).toEqual(twoCases);
    await userEvent.keyboard("{Escape}");
    expect(useStudyStore.getState().tool).toBeNull();
  });
});

describe("the load tool, when there are several cases", () => {
  it("says which one the load belongs to", () => {
    act(() => useStudyStore.getState().show("shock"));
    act(() => useStudyStore.getState().openTool(part, "load"));
    render(<ToolPanel part={part} />);
    expect(screen.getByText("Cas de charge : Choc latéral")).toBeVisible();
    act(() => useStudyStore.getState().edit(part, "weight"));
    expect(screen.getByText("Cas de charge : Cas 1")).toBeVisible();
    act(() => useStudyStore.getState().remove("shock"));
    expect(screen.queryByText(/^Cas de charge :/)).toBeNull();
  });
});
