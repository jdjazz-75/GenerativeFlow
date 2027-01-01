import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { choose, chosen, currentStudy, openStudy, region, simpleStudy } from "@/test/studies";

import { StudyTools } from "./StudyTools";
import { ToolPanel } from "./ToolPanel";

const ok = () => screen.getByRole("button", { name: "OK" });
const reason = () => screen.getAllByRole("status").at(-1)?.textContent;
const select = (...faces: number[]) => act(() => choose(...faces));
const thickness = () => screen.getByRole("textbox", { name: "Matière gardée autour" });
const panel = (name: string) => screen.getByRole("region", { name });

const open = (id?: string) => {
  const { openTool, edit } = useStudyStore.getState();
  if (id === undefined) openTool(part, "preserved");
  else edit(part, id);
  render(<ToolPanel part={part} />);
};

beforeEach(() => openStudy({ ...simpleStudy, preserved: [region] }));

describe("the preserved region tool", () => {
  it("keeps the chosen faces, over the chosen thickness", async () => {
    open();
    expect(panel("Nouvelle zone conservée")).toHaveTextContent("conservées d'office");
    expect(reason()).toBe("Choisissez au moins une face.");
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().preserved).toEqual([region]);

    select(7);
    expect(thickness()).toHaveValue("3");
    await userEvent.clear(thickness());
    await userEvent.type(thickness(), "4,5{Enter}");
    expect(currentStudy().preserved).toMatchObject([region, { number: 2, faces: [7], thickness_mm: 4.5 }]);
  });

  it("refuses an impossible thickness, and advises against a thin one", async () => {
    select(7);
    open();
    expect(panel("Nouvelle zone conservée")).toHaveTextContent("En dessous de 2 mm, c'est fragile une fois imprimé.");
    for (const wrong of ["0", "-1", "abc", "1001"]) {
      await userEvent.clear(thickness());
      await userEvent.type(thickness(), wrong);
      expect(thickness()).toBeInvalid();
      expect(ok()).toHaveAttribute("aria-disabled", "true");
    }
    await userEvent.clear(thickness());
    await userEvent.type(thickness(), "1.5");
    expect(ok()).toHaveAttribute("aria-disabled", "false"); // the check list warns about it
  });

  it("names what already keeps these faces", () => {
    open();
    expect(screen.queryByText(/Déjà gardées/)).toBeNull();
    select(4, 5);
    expect(screen.getByText(/Déjà gardées par/)).toHaveTextContent(
      "Déjà gardées par Fixation 1 et Zone conservée 1 : l'épaisseur la plus grande l'emporte.",
    );
  });

  it("changes a region that exists", async () => {
    open("zone");
    expect(panel("Zone conservée 1")).toBeVisible();
    expect(chosen()).toEqual([4, 5, 6]);
    expect(screen.getByText(/Déjà gardées par/)).toHaveTextContent("Fixation 1 :"); // and not by itself
    select(6);
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().preserved).toEqual([{ ...region, faces: [6] }]);
  });
});

describe("the ribbon", () => {
  const all = () => screen.getByRole("button", { name: "Conserver tous les perçages" });

  it("keeps every hole in one click, then says that there is nothing left to do", async () => {
    render(<StudyTools part={part} />);
    await userEvent.click(all());
    expect(currentStudy().preserved).toMatchObject([region, { faces: [3, 7] }]);
    expect(all()).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(all());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Tous les perçages sont déjà dans une zone conservée.");
  });

  it("explains that a part without any hole has nothing to keep", async () => {
    render(<StudyTools part={{ ...part, holes: [] }} />);
    expect(all()).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(all());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Cette pièce n'a aucun perçage.");
  });
});
