import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useEngine } from "@/lib/engine/engineStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { choose, chosen, currentStudy, openStudy, simpleStudy, support } from "@/test/studies";

import { ToolPanel } from "./ToolPanel";

const ok = () => screen.getByRole("button", { name: "OK" });
const radio = (name: string) => screen.getByRole("radio", { name });
const reason = () => screen.getAllByRole("status").at(-1)?.textContent;
const select = (...faces: number[]) => act(() => choose(...faces));
const thickness = () => screen.getByRole("textbox", { name: "Matière gardée autour" });

const open = (id?: string) => {
  const { openTool, edit } = useStudyStore.getState();
  if (id === undefined) openTool(part, "support");
  else edit(part, id);
  render(<ToolPanel part={part} />);
};

beforeEach(() => openStudy(simpleStudy));

describe("the support tool", () => {
  it("fixes the chosen faces with Enter", async () => {
    open();
    expect(screen.getByRole("region", { name: "Nouvelle fixation" })).toBeVisible();
    expect(ok()).toHaveAttribute("aria-disabled", "true");
    expect(reason()).toBe("Choisissez au moins une face.");
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().supports).toEqual([support]);

    select(6);
    expect(screen.getByRole("region", { name: "Faces" })).toHaveTextContent("1 perçage");
    expect(ok()).toHaveAttribute("aria-disabled", "false");
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().supports).toMatchObject([support, { number: 2, faces: [6], kind: "fixed" }]);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("names the support that already holds one of the faces", () => {
    open();
    select(6, 5);
    expect(screen.getByRole("region", { name: "Faces" })).toHaveTextContent("déjà dans Fixation 1");
    expect(ok()).toHaveAttribute("aria-disabled", "true");
  });

  it("says what a sliding support leaves free", async () => {
    select(6);
    open();
    expect(screen.queryByText(/Reste libre/)).toBeNull();
    await userEvent.click(radio("Appui glissant"));
    expect(screen.getByText(/Reste libre/)).toHaveTextContent("tourner autour de l'axe du perçage et glisser le long");
    select(0);
    expect(screen.getByText(/Reste libre/)).toHaveTextContent("glisser le long de la face plane");
    select(2);
    expect(screen.getByText(/Reste libre/)).toHaveTextContent("glisser le long de la surface");
  });

  it("refuses a thickness beside its field, with a comma or a point", async () => {
    select(6);
    open();
    await userEvent.clear(thickness());
    await userEvent.type(thickness(), "0");
    expect(thickness()).toHaveAccessibleDescription(/plus grande que 0/);
    await userEvent.clear(thickness());
    await userEvent.type(thickness(), "2,5{Enter}");
    expect(currentStudy().supports[1]?.preserved_thickness_mm).toBe(2.5);
  });

  it("changes an existing one, or leaves it alone with Escape", async () => {
    open("wall");
    expect(screen.getByRole("region", { name: "Fixation 1" })).toBeVisible();
    expect(chosen()).toEqual([4, 5]);
    await userEvent.click(radio("Appui glissant"));
    await userEvent.keyboard("{Escape}");
    expect(useStudyStore.getState().tool).toBeNull();
    expect(currentStudy()).toEqual(simpleStudy);
  });

  it("extends its faces as the selection does", async () => {
    select(4, 5);
    open("wall");
    await userEvent.click(screen.getByRole("button", { name: "Sélectionner les semblables" }));
    expect(screen.getByRole("region", { name: "Faces" })).toHaveTextContent("3 perçages");
    await userEvent.click(screen.getByRole("button", { name: "Tout enlever" }));
    expect(chosen()).toEqual([]);
  });

  it("cannot be accepted while the engine is stopped, and says so", async () => {
    select(6);
    open();
    act(() => useEngine.setState({ status: "lost" }));
    expect(reason()).toMatch(/start\.bat/);
    await userEvent.click(ok());
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().supports).toEqual([support]);
    expect(useStudyStore.getState().tool).not.toBeNull();
  });
});
