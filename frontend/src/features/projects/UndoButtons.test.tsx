import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { ASA } from "@/test/materials";
import { openedProject, projectWith } from "@/test/projects";

import { UndoButtons } from "./UndoButtons";

const material = () => useProject.getState().opened?.content.studies[0]?.material.name;
const undo = () => screen.getByRole("button", { name: "Annuler la modification" });
const redo = () => screen.getByRole("button", { name: "Rétablir la modification" });
const press = (keys: string) => userEvent.keyboard(keys);

beforeEach(() => {
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" });
  useProject.setState({ ...useProject.getInitialState(), opened: openedProject }, true);
  render(
    <>
      <UndoButtons />
      <textarea aria-label="note" />
      <input aria-label="nom" />
      <input type="range" aria-label="curseur" />
      <select aria-label="matière" />
    </>,
  );
});

const chooseAsa = () => act(() => useProject.getState().change({ studies: projectWith({ material: ASA }).content.studies }));

describe("the arrows of the application bar", () => {
  it("say why they cannot be used, and do nothing then", async () => {
    expect(undo()).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(undo());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Aucun changement de l'étude à annuler");
    await userEvent.click(undo());
    expect(useProject.getState().unsaved).toBe(false);
    await userEvent.hover(redo());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Aucun changement de l'étude à rétablir");
  });

  it("go back and forth, and give their shortcut", async () => {
    chooseAsa();
    expect(undo()).toHaveAttribute("aria-disabled", "false");
    await userEvent.click(undo());
    expect(material()).toBe("PLA");
    await userEvent.hover(redo());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Ctrl + Y");
    await userEvent.click(redo());
    expect(material()).toBe("ASA");
    await userEvent.hover(undo());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Ctrl + Z");
  });

  it("wait for the engine, as every other change does", async () => {
    chooseAsa();
    act(() => useEngine.setState({ status: "lost" }));
    expect(undo()).toHaveAttribute("aria-disabled", "true");
    await press("{Control>}z{/Control}");
    expect(material()).toBe("ASA");
  });

  it("are not there without a project", () => {
    act(() => useProject.setState({ opened: null }));
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the keys", () => {
  beforeEach(chooseAsa);

  it("undo with Ctrl + Z, redo with Ctrl + Y or Ctrl + Shift + Z", async () => {
    await press("{Control>}z{/Control}");
    expect(material()).toBe("PLA");
    await press("{Control>}y{/Control}");
    expect(material()).toBe("ASA");
    await press("{Control>}Z{/Control}"); // caps lock
    expect(material()).toBe("PLA");
    await press("{Control>}{Shift>}Z{/Shift}{/Control}");
    expect(material()).toBe("ASA");
  });

  it.each(["note", "nom"])("leave the study alone while the user types in the field: %s", async (name) => {
    await userEvent.click(screen.getByLabelText(name));
    await press("{Control>}z{/Control}");
    expect(material()).toBe("ASA");
  });

  it.each(["curseur", "matière"])("act on the study from what is not typed in: %s", async (name) => {
    act(() => screen.getByLabelText(name).focus());
    await press("{Control>}z{/Control}");
    expect(material()).toBe("PLA");
  });

  it("are not confused with others", async () => {
    await press("z");
    await press("{Alt>}{Control>}z{/Control}{/Alt}"); // AltGr
    expect(material()).toBe("ASA");
  });
});
