import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Material } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { ASA, libraryOf, PLA } from "@/test/materials";

import { MaterialForm } from "./MaterialForm";

const saveMaterial = vi.spyOn(api, "saveMaterial");
const onDone = vi.fn();
const library = libraryOf(PLA, ASA);

beforeEach(() => {
  saveMaterial.mockReset().mockResolvedValue(library);
  onDone.mockReset();
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" });
});
afterEach(() => i18n.changeLanguage("fr"));

function show(material: Material | null, previousName: string | null = material?.name ?? null) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MaterialForm material={material} previousName={previousName} library={library} onDone={onDone} />
    </QueryClientProvider>,
  );
}

const field = (name: string) => screen.getByRole("textbox", { name });
const ok = () => userEvent.click(screen.getByRole("button", { name: "OK" }));
const write = async (name: string, text: string) => {
  await userEvent.clear(field(name));
  if (text) await userEvent.type(field(name), text);
};

describe("the form of a material", () => {
  it("changes one value and leaves the others exactly as they were", async () => {
    show(PLA);
    expect(field("Module d'élasticité")).toHaveValue("3000");
    expect(field("Coefficient de Poisson")).toHaveValue("0,35");
    expect(field("Nom")).toHaveAttribute("readonly");
    await write("Module d'élasticité", "3 100,5");
    await ok();
    expect(saveMaterial).toHaveBeenCalledExactlyOnceWith("PLA", { ...PLA, young_modulus_mpa: 3100.5 });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("writes and reads the numbers of the other language", async () => {
    await act(() => i18n.changeLanguage("en"));
    show(PLA);
    expect(field("Poisson's ratio")).toHaveValue("0.35");
    await write("Density", "1.3");
    await ok();
    expect(saveMaterial).toHaveBeenCalledExactlyOnceWith("PLA", { ...PLA, density_g_cm3: 1.3 });
  });

  it("warns about a probable mistake of unit, without refusing it", async () => {
    show(ASA);
    await write("Module d'élasticité", "3");
    expect(field("Module d'élasticité")).toHaveAccessibleDescription(/20 à 30.000 MPa.*GPa/);
    await write("Masse volumique", "1240");
    expect(field("Masse volumique")).toHaveAccessibleDescription(/kg\/m³/);
    await write("Résistance entre couches", "0,55");
    expect(field("Résistance entre couches")).toHaveAccessibleDescription(/fraction/);
    await ok();
    expect(saveMaterial).toHaveBeenCalledOnce();
  });

  it("refuses impossible and missing values beside their field, and goes to the first one", async () => {
    show(ASA);
    await write("Coefficient de Poisson", "0,5");
    expect(field("Coefficient de Poisson")).toHaveAccessibleDescription(/moins de 0,5/);
    await write("Résistance à la traction", "");
    expect(field("Résistance à la traction")).not.toBeInvalid(); // not finished yet
    await ok();
    expect(field("Résistance à la traction")).toBeInvalid();
    expect(field("Coefficient de Poisson")).toHaveFocus();
    expect(saveMaterial).not.toHaveBeenCalled();
    await write("Coefficient de Poisson", "0,4");
    await write("Résistance à la traction", "40");
    await ok();
    expect(saveMaterial).toHaveBeenCalledOnce();
  });

  it("wants a name of its own", async () => {
    show(ASA);
    await write("Nom", "pla");
    expect(field("Nom")).toHaveAccessibleDescription(/s'appelle déjà « PLA »/);
    await ok();
    await write("Nom", "  ");
    await ok();
    expect(field("Nom")).toHaveAccessibleDescription(/Donnez un nom/);
    expect(saveMaterial).not.toHaveBeenCalled();
    await write("Nom", " asa gris ");
    await userEvent.keyboard("{Enter}");
    expect(saveMaterial).toHaveBeenCalledExactlyOnceWith("ASA", { ...ASA, name: "asa gris" });
  });

  it("starts empty for a new material, without any value the user has not given", async () => {
    show(null);
    for (const box of screen.getAllByRole("textbox")) expect(box).toHaveValue("");
    await write("Nom", "Nylon");
    await ok();
    expect(field("Module d'élasticité")).toHaveFocus();
    expect(saveMaterial).not.toHaveBeenCalled();
  });

  it("creates a copy under another name", async () => {
    show({ ...PLA, name: "PLA (2)" }, null);
    expect(field("Nom")).not.toHaveAttribute("readonly");
    await ok();
    expect(saveMaterial).toHaveBeenCalledExactlyOnceWith(null, { ...PLA, name: "PLA (2)" });
  });

  it("gives up with Escape, and goes to the next line in the note", async () => {
    show(ASA);
    await userEvent.type(field("Note"), "a{Enter}b");
    expect(field("Note")).toHaveValue("a\nb");
    expect(saveMaterial).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(onDone).toHaveBeenCalledOnce();
    expect(saveMaterial).not.toHaveBeenCalled();
  });

  it("says why the engine refused, and keeps what was written", async () => {
    saveMaterial.mockRejectedValueOnce(new ApiError("material_not_found", { name: "ASA" }));
    show(ASA);
    await write("Masse volumique", "1,1");
    await ok();
    expect(await screen.findByRole("alert")).toHaveTextContent("« ASA » n'est plus dans la bibliothèque");
    expect(field("Masse volumique")).toHaveValue("1,1");
    expect(onDone).not.toHaveBeenCalled();
  });
});
