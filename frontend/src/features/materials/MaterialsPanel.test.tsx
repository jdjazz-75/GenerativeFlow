import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type MaterialLibrary } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { ASA, libraryOf, PLA } from "@/test/materials";

import { MaterialsPanel } from "./MaterialsPanel";

const listMaterials = vi.spyOn(api, "listMaterials");
const deleteMaterial = vi.spyOn(api, "deleteMaterial");
const resetMaterial = vi.spyOn(api, "resetMaterial");
const changed = { ...PLA, young_modulus_mpa: 3100 };

beforeEach(() => {
  deleteMaterial.mockReset().mockResolvedValue(libraryOf(changed));
  resetMaterial.mockReset().mockResolvedValue(libraryOf(PLA, ASA));
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" });
});

async function show(library: MaterialLibrary = libraryOf(changed, ASA)) {
  listMaterials.mockReset().mockResolvedValue(library);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MaterialsPanel onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Modifier PLA" });
}

const act = async (name: string, action: string) => {
  await userEvent.click(screen.getByRole("button", { name: `Actions pour ${name}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${action}`) }));
};
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("the library of materials", () => {
  it("lists the materials, and says that the supplied values are indicative", async () => {
    await show();
    expect(screen.getByText(/indicatives.*fiche technique/)).toBeVisible();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/PLA.*modifiée.*3.100 MPa/);
    expect(rows[1]).not.toHaveTextContent("modifiée");
    expect(screen.queryByText(/illisible/)).toBeNull();
  });

  it("opens the form of a material, then comes back", async () => {
    await show();
    await press("Modifier ASA");
    expect(screen.getByRole("textbox", { name: "Nom" })).toHaveValue("ASA");
    await press("Annuler");
    await press("Nouvelle matière");
    expect(screen.getByRole("textbox", { name: "Nom" })).toHaveValue("");
    await press("Annuler");
    await act("PLA", "Dupliquer");
    expect(screen.getByRole("textbox", { name: "Nom" })).toHaveValue("PLA (2)");
    expect(screen.getByRole("textbox", { name: "Module d'élasticité" })).toHaveValue("3100");
  });

  it("deletes an own material once this is confirmed", async () => {
    await show();
    await act("ASA", "Supprimer");
    expect(screen.getByText(/Supprimer « ASA »/)).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText(/Supprimer « ASA »/)).toBeNull();
    await act("ASA", "Supprimer");
    await press("Annuler");
    expect(deleteMaterial).not.toHaveBeenCalled();
    await act("ASA", "Supprimer");
    await press("Supprimer");
    expect(deleteMaterial).toHaveBeenCalledExactlyOnceWith("ASA");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("gives a supplied material its first values again, once this is confirmed", async () => {
    await show();
    await act("PLA", "Revenir aux valeurs de départ");
    expect(resetMaterial).not.toHaveBeenCalled();
    await press("Revenir aux valeurs de départ");
    expect(resetMaterial).toHaveBeenCalledExactlyOnceWith("PLA");
    expect(screen.getAllByRole("listitem")[0]).not.toHaveTextContent("modifiée");
  });

  it("greys what does not apply, and says why", async () => {
    await show(libraryOf(PLA, ASA));
    await press("Actions pour PLA");
    expect(screen.getByRole("menuitem", { name: /^Supprimer/ })).toHaveTextContent("fournis");
    expect(screen.getByRole("menuitem", { name: /^Revenir/ })).toHaveTextContent("déjà");
    await userEvent.click(screen.getByRole("menuitem", { name: /^Supprimer/ }));
    expect(screen.queryByText(/Supprimer « PLA »/)).toBeNull();
    await userEvent.keyboard("{Escape}");
    await press("Actions pour ASA");
    expect(screen.getByRole("menuitem", { name: /^Revenir/ })).toHaveTextContent("Seuls PLA et PETG");
  });

  it("tells that the file was damaged, and why a deletion failed", async () => {
    await show({ ...libraryOf(PLA, ASA), was_reset: true });
    expect(screen.getByText(/materials\.damaged\.json/)).toBeVisible();
    deleteMaterial.mockRejectedValueOnce(new ApiError("material_not_found", { name: "ASA" }));
    await act("ASA", "Supprimer");
    await press("Supprimer");
    expect(await screen.findByRole("alert")).toHaveTextContent("« ASA » n'est plus dans la bibliothèque");
  });
});
