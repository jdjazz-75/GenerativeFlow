import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, type Material, type MaterialLibrary } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { ASA, libraryOf, PLA } from "@/test/materials";
import { openedProject } from "@/test/projects";

import { StudyMaterial } from "./StudyMaterial";

const listMaterials = vi.spyOn(api, "listMaterials");
const onLibrary = vi.fn();

beforeEach(() => {
  onLibrary.mockReset();
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" });
});

async function show(material: Material, library: MaterialLibrary) {
  listMaterials.mockReset().mockResolvedValue(library);
  useProject.setState({
    opened: { ...openedProject, content: { note: "la note", study: { material } } },
    unsaved: false,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StudyMaterial onLibrary={onLibrary} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(choice()).toBeEnabled()); // the library has been read
}

const choice = () => screen.getByRole("combobox", { name: "Matière du projet" });
const used = () => useProject.getState().opened?.content;
const takeAgain = () => screen.queryByRole("button", { name: "Reprendre les valeurs de la bibliothèque" });

describe("the material of the open project", () => {
  it("shows the values used, and changes to another one of the library", async () => {
    await show(PLA, libraryOf(PLA, ASA));
    expect(choice()).toHaveDisplayValue("PLA");
    expect(screen.getByText(/^3.000 MPa$/)).toBeVisible();
    expect(screen.getByText("1,24 g/cm³")).toBeVisible();
    expect(takeAgain()).toBeNull();
    await userEvent.selectOptions(choice(), "ASA");
    expect(used()).toEqual({ note: "la note", study: { material: ASA } });
    expect(useProject.getState().unsaved).toBe(true);
    expect(screen.getByText("1,07 g/cm³")).toBeVisible();
  });

  it("keeps its values when the library changes, says so, and takes the new ones on demand", async () => {
    const changed = { ...PLA, young_modulus_mpa: 3100 };
    await show(PLA, libraryOf(changed));
    expect(used()?.study.material).toEqual(PLA);
    expect(useProject.getState().unsaved).toBe(false);
    expect(screen.getByRole("note")).toHaveTextContent(/Module d'élasticité : 3.100 MPa/);
    expect(screen.getByRole("note")).not.toHaveTextContent("Masse volumique");
    const button = takeAgain();
    if (!button) throw new Error("no button");
    await userEvent.click(button);
    expect(used()?.study.material).toEqual(changed);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("keeps a material that is gone from the library", async () => {
    await show(ASA, libraryOf(PLA));
    expect(choice()).toHaveDisplayValue("ASA (absente de la bibliothèque)");
    expect(screen.getByText("1,07 g/cm³")).toBeVisible();
    expect(takeAgain()).toBeNull();
    await userEvent.selectOptions(choice(), "PLA");
    expect(used()?.study.material).toEqual(PLA);
    expect(screen.queryByRole("option", { name: /ASA/ })).toBeNull();
  });

  it("cannot be changed without the engine, and says why", async () => {
    await show(PLA, libraryOf({ ...PLA, young_modulus_mpa: 3100 }));
    act(() => useEngine.setState({ status: "lost" }));
    expect(choice()).toBeDisabled();
    expect(choice()).toHaveAccessibleDescription(/start\.bat/);
    expect(takeAgain()).toHaveAttribute("aria-disabled", "true");
  });

  it("opens the library", async () => {
    await show(PLA, libraryOf(PLA));
    await userEvent.click(screen.getByRole("button", { name: "Matériaux…" }));
    expect(onLibrary).toHaveBeenCalledOnce();
  });
});
