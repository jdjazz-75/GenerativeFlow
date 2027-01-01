import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { ASA, libraryOf, PLA } from "@/test/materials";
import { examplePart as part } from "@/test/parts";
import { currentStudy, openStudy, simpleStudy } from "@/test/studies";

import { StudyList } from "./StudyList";
import { StudyTree } from "./StudyTree";
import { ToolPanel } from "./ToolPanel";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const rows = () => within(screen.getByRole("region", { name: "Études" })).getAllByRole("listitem");
const names = () => rows().map((row) => row.textContent);
const nameField = () => screen.getByRole("textbox", { name: "Nom" });

beforeEach(async () => {
  openStudy(simpleStudy);
  const listMaterials = vi.spyOn(api, "listMaterials").mockResolvedValue(libraryOf(PLA, ASA));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StudyList part={part} />
      <StudyTree part={part} />
      <ToolPanel part={part} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(listMaterials).toHaveBeenCalled());
});

describe("the studies of the project", () => {
  it("are listed, and the tree is about the one that is shown", async () => {
    expect(names()).toEqual(["Étude 1"]);
    expect(button("Étude 1")).toHaveAttribute("aria-current", "true");
    await userEvent.click(button("Dupliquer Étude 1"));
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
    expect(button("Étude 2")).toHaveAttribute("aria-current", "true");
    expect(button("Étude 1")).not.toHaveAttribute("aria-current");
    expect(within(screen.getByRole("region", { name: "Étude 2" })).getByText("Fixation 1")).toBeVisible();

    await userEvent.click(button("Supprimer Fixation 1"));
    expect(screen.getByText("Aucune fixation")).toBeVisible();
    await userEvent.click(button("Étude 1"));
    expect(within(screen.getByRole("region", { name: "Étude 1" })).getByText("Fixation 1")).toBeVisible();
  });

  it("start with the PLA of the library, whatever the material of the others", async () => {
    act(() => openStudy({ ...simpleStudy, material: ASA }));
    await userEvent.click(button("Nouvelle étude"));
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
    expect(currentStudy()).toMatchObject({ number: 2, material: PLA, target_mass_percent: 30, supports: [] });
  });

  it("are renamed with a double-click, and a wrong name says why", async () => {
    await userEvent.click(button("Dupliquer Étude 1"));
    await userEvent.dblClick(button("Étude 1"));
    expect(screen.getByRole("region", { name: "Renommer Étude 1" })).toBeVisible();
    expect(currentStudy().number).toBe(1);
    expect(nameField()).toHaveFocus();
    await userEvent.keyboard("ÉTUDE 2");
    expect(screen.getByRole("status")).toHaveTextContent("Une autre étude s'appelle déjà « Étude 2 ».");
    expect(nameField()).toBeInvalid();
    await userEvent.keyboard("{Enter}");
    expect(currentStudy().name).toBeNull();
    await userEvent.clear(nameField());
    expect(screen.getByRole("status")).toHaveTextContent("Donnez un nom à cette étude.");
    await userEvent.keyboard("Légère{Enter}");
    expect(names()).toEqual(["Légère", "Étude 2"]);
    expect(screen.queryByRole("textbox")).toBeNull();

    await userEvent.dblClick(button("Légère"));
    await userEvent.keyboard("Étude 1{Enter}");
    expect(currentStudy().name).toBeNull(); // the usual name follows the language
  });

  it("offer the same actions with the right button", async () => {
    await userEvent.pointer({ keys: "[MouseRight]", target: button("Étude 1") });
    const items = within(screen.getByRole("menu", { name: "Étude 1" })).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Afficher Étude 1",
      "Renommer Étude 1",
      "Dupliquer Étude 1",
      expect.stringContaining("Supprimer Étude 1"),
    ]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Renommer Étude 1" }));
    expect(useStudyStore.getState().tool).toMatchObject({ kind: "study", id: "study" });
  });

  it("are deleted, except the last one, and come back with an undo", async () => {
    const remove = button("Supprimer Étude 1");
    expect(remove).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(remove);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Un projet garde au moins une étude.");
    act(() => button("Étude 1").focus());
    await userEvent.keyboard("{Delete}");
    expect(names()).toEqual(["Étude 1"]);

    await userEvent.click(button("Dupliquer Étude 1"));
    await userEvent.click(button("Supprimer Étude 2"));
    expect(names()).toEqual(["Étude 1"]);
    expect(button("Étude 1")).toHaveAttribute("aria-current", "true");
    act(() => useProject.getState().undo());
    expect(names()).toEqual(["Étude 1", "Étude 2"]);
    expect(button("Étude 2")).toHaveAttribute("aria-current", "true");
  });

  it("do not change while the engine is stopped, but can still be looked at", async () => {
    await userEvent.click(button("Dupliquer Étude 1"));
    act(() => useEngine.setState({ status: "lost" }));
    for (const name of ["Nouvelle étude", "Dupliquer Étude 1", "Supprimer Étude 1"]) {
      expect(button(name)).toHaveAttribute("aria-disabled", "true");
    }
    await userEvent.click(button("Étude 1"));
    expect(button("Étude 1")).toHaveAttribute("aria-current", "true");
  });
});
