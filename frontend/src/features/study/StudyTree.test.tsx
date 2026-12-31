import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import "@/i18n";
import { useEngine } from "@/lib/engine/engineStore";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { box, chosen, currentStudy, cylinder, openStudy, region, simpleStudy, twoCases } from "@/test/studies";
import { usePick } from "@/viewer/pickStore";

import { StudyTree } from "./StudyTree";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const support = () => button("Fixation 1 Fixe · 1 perçage");
const load = () => button("Effort 1 10 kg · 1 face");
const store = () => useStudyStore.getState();

beforeEach(() => {
  usePreferences.setState(usePreferences.getInitialState(), true);
  openStudy(simpleStudy);
  render(<StudyTree part={part} />);
});

describe("the tree of the study", () => {
  it("shows everything the study is made of", () => {
    expect(screen.getByRole("region", { name: "Étude 1" })).toBeVisible();
    expect(button("Matière PLA")).toBeVisible();
    expect(button(/^Masse visée 30/)).toBeVisible();
    expect(within(screen.getByRole("list", { name: "Fixations" })).getAllByRole("listitem")).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Cas 1" })).getAllByRole("listitem")).toHaveLength(1);
    expect(load()).toBeVisible();
  });

  it("says what is not there yet", () => {
    act(() => openStudy());
    expect(screen.getByText("Aucune fixation")).toBeVisible();
    expect(screen.getByText("Aucun effort")).toBeVisible();
  });

  it("writes the forces in the chosen unit", () => {
    act(() => usePreferences.getState().change({ force_unit: "N" }));
    expect(button("Effort 1 98,1 N · 1 face")).toBeVisible();
  });

  it("chooses an element with a click, and opens it with a double-click", async () => {
    await userEvent.hover(support());
    expect(usePick.getState().hovered).toEqual([4, 5]);
    await userEvent.click(support());
    expect(support()).toHaveAttribute("aria-pressed", "true");
    expect(load()).toHaveAttribute("aria-pressed", "false");
    expect(chosen()).toEqual([4, 5]);
    await userEvent.dblClick(load());
    expect(store().tool).toMatchObject({ kind: "load", id: "weight" });
    expect(chosen()).toEqual([0]);
  });

  it("hides an element and shows it again, which is not a change of the study", async () => {
    await userEvent.click(button("Masquer Fixation 1"));
    expect([...store().hidden]).toEqual(["wall"]);
    await userEvent.click(button("Montrer Fixation 1"));
    expect([...store().hidden]).toEqual([]);
    expect(useProject.getState().unsaved).toBe(false);
  });

  it("deletes an element with its button or its key, and can undo it", async () => {
    await userEvent.click(button("Supprimer Effort 1"));
    expect(currentStudy().load_cases[0]?.loads).toEqual([]);
    act(() => support().focus());
    await userEvent.keyboard("{Delete}");
    expect(currentStudy().supports).toEqual([]);
    act(() => useProject.getState().undo());
    act(() => useProject.getState().undo());
    expect(currentStudy()).toEqual(simpleStudy);
  });

  it("offers the same actions with the right button", async () => {
    await userEvent.pointer({ keys: "[MouseRight]", target: support() });
    const names = within(screen.getByRole("menu", { name: "Fixation 1" })).getAllByRole("menuitem");
    expect(names.map((item) => item.textContent)).toEqual([
      "Modifier Fixation 1",
      "Masquer Fixation 1",
      "Supprimer Fixation 1",
    ]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Modifier Fixation 1" }));
    expect(store().tool).toMatchObject({ kind: "support", id: "wall" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("leads to the fields of the material and of the mass", async () => {
    await userEvent.click(button("Matière PLA"));
    expect(store().wanted).toBe("material");
    act(() => store().openTool(part, "support"));
    await userEvent.click(button(/^Masse visée/));
    expect(store()).toMatchObject({ wanted: "target_mass", tool: null });
  });

  it("deletes nothing while the engine is stopped", async () => {
    act(() => useEngine.setState({ status: "lost" }));
    expect(button("Supprimer Fixation 1")).toHaveAttribute("aria-disabled", "true");
    act(() => support().focus());
    await userEvent.keyboard("{Delete}");
    expect(currentStudy()).toEqual(simpleStudy);
  });
});

describe("the load cases of the tree", () => {
  const first = () => button("Cas 1");
  const second = () => button("Choc latéral × 2");
  beforeEach(() => act(() => openStudy(twoCases)));

  it("say which one is shown, and a click shows another one", async () => {
    expect(first()).toHaveAttribute("aria-current", "true");
    expect(second()).not.toHaveAttribute("aria-current");
    await userEvent.click(second());
    expect(second()).toHaveAttribute("aria-current", "true");
    expect(first()).not.toHaveAttribute("aria-current");
    expect(store().tool).toBeNull();
    await userEvent.click(load());
    expect(first()).toHaveAttribute("aria-current", "true");
    await userEvent.dblClick(second());
    expect(store().tool).toMatchObject({ kind: "load_case", id: "shock" });
  });

  it("are copied and deleted, with their loads", async () => {
    await userEvent.click(button("Dupliquer Choc latéral"));
    expect(button("Choc latéral (2) × 2")).toHaveAttribute("aria-current", "true");
    expect(button("Effort 3 5,097 kg · 1 perçage")).toBeVisible();
    await userEvent.click(button("Supprimer Choc latéral (2)"));
    act(() => second().focus());
    await userEvent.keyboard("{Delete}");
    expect(currentStudy()).toEqual(simpleStudy);
    expect(useProject.getState().past).toHaveLength(3);
  });

  it("offer the same actions with the right button", async () => {
    await userEvent.pointer({ keys: "[MouseRight]", target: second() });
    const names = within(screen.getByRole("menu", { name: "Choc latéral" })).getAllByRole("menuitem");
    expect(names.map((item) => item.textContent)).toEqual([
      "Afficher Choc latéral",
      "Modifier Choc latéral",
      "Dupliquer Choc latéral",
      "Supprimer Choc latéral",
    ]);
  });

  it("the last one cannot be deleted, and says why", async () => {
    act(() => openStudy(simpleStudy));
    const remove = button("Supprimer Cas 1");
    expect(remove).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(remove);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Une étude garde au moins un cas de charge.");
    act(() => first().focus());
    await userEvent.keyboard("{Delete}");
    expect(currentStudy()).toEqual(simpleStudy);
  });
});

describe("the preserved regions of the tree", () => {
  const zones = () => within(screen.getByRole("list", { name: "Zones conservées" }));
  const chosenRegion = () => button("Zone conservée 1 5 mm");
  beforeEach(() => act(() => openStudy({ ...simpleStudy, preserved: [region] })));

  it("are the chosen ones, then those that come with a support or a load", async () => {
    const rows = zones().getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Zone conservée 1 5 mm",
      "D'office : Fixation 1 3 mm",
      "D'office : Effort 1 3 mm",
    ]);
    await userEvent.click(button("D'office : Fixation 1 3 mm"));
    expect(chosen()).toEqual([4, 5]);
    await userEvent.dblClick(button("D'office : Fixation 1 3 mm")); // where its thickness is written
    expect(store().tool).toMatchObject({ kind: "support", id: "wall" });
  });

  it("are chosen, hidden, changed and deleted like the others", async () => {
    await userEvent.click(chosenRegion());
    expect(chosen()).toEqual([4, 5, 6]);
    await userEvent.click(button("Masquer Zone conservée 1"));
    expect([...store().hidden]).toEqual(["zone"]);
    await userEvent.dblClick(chosenRegion());
    expect(store().tool).toMatchObject({ kind: "preserved", id: "zone" });
    act(() => store().cancel());
    await userEvent.click(button("Supprimer Zone conservée 1"));
    expect(currentStudy()).toEqual(simpleStudy);
  });

  it("an automatic one leaves with its element", async () => {
    await userEvent.click(button("Supprimer Fixation 1"));
    await userEvent.click(button("Supprimer Effort 1"));
    expect(zones().getAllByRole("listitem")).toHaveLength(1);
    await userEvent.click(button("Supprimer Zone conservée 1"));
    expect(zones().getByText("Aucune zone conservée")).toBeVisible();
  });
});

describe("the spaces to keep empty", () => {
  const list = () => within(screen.getByRole("list", { name: "Zones interdites" }));

  it("are listed with their size, or said to be missing", () => {
    expect(list().getByText("Aucune zone interdite")).toBeVisible();
    act(() => openStudy({ ...simpleStudy, obstacles: [cylinder, { ...box, number: 2 }] }));
    expect(button("Zone interdite 1 Ø 12 × 30 mm")).toBeVisible();
    expect(button("Zone interdite 2 20 × 10 × 10 mm")).toBeVisible();
    // They keep no matter.
    expect(within(screen.getByRole("list", { name: "Zones conservées" })).queryByText(/interdite/)).toBeNull();
  });

  it("are chosen, hidden, opened and deleted like the others", async () => {
    act(() => openStudy({ ...simpleStudy, obstacles: [cylinder, { ...box, number: 2 }] }));
    await userEvent.click(button(/^Zone interdite 1 Ø/));
    expect(chosen()).toEqual([4, 5]);
    await userEvent.click(button(/^Zone interdite 2 20/));
    expect(button(/^Zone interdite 2 20/)).toHaveAttribute("aria-pressed", "true");
    expect(chosen()).toEqual([]);
    await userEvent.click(button("Masquer Zone interdite 2"));
    expect(store().hidden).toEqual(new Set(["tool"]));
    await userEvent.dblClick(button(/^Zone interdite 2 20/));
    expect(store().tool).toMatchObject({ kind: "obstacle", id: "tool", shape: "box" });
    await userEvent.click(button("Supprimer Zone interdite 2"));
    expect(currentStudy().obstacles).toEqual([cylinder]);
    expect(store().tool).toBeNull();
  });
});
