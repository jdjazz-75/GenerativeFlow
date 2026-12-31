import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { openStep, viewer } from "./parts";
import { button, checks, clickAt, END, fixWall, openStudy, panel, PLATE, press10kg, ready, studyOf, tree } from "./studies";

const SINGLE = "Un seul cas de charge";
const nameField = (page: Page) => page.getByRole("textbox", { name: "Nom", exact: true });

test("a side shock is described next to the weight, and found again the next day", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await press10kg(start);
  await ready(start);

  // The warning leads to what makes it disappear.
  await checks(start).getByRole("button", { name: new RegExp(SINGLE) }).click();
  const tool = panel(start, "Nouveau cas de charge");
  await expect(tool).toContainText("Elle ne change ni les efforts, ni la vérification de la résistance.");
  await expect(nameField(start)).toBeFocused();
  await expect(nameField(start)).toHaveValue("Cas 2");
  await start.keyboard.type("cas 1");
  await expect(tool).toContainText("Un autre cas s'appelle déjà « Cas 1 ».");
  await expect(button(start, "OK")).toHaveAttribute("aria-disabled", "true");
  await nameField(start).fill("Choc latéral");
  await start.getByRole("textbox", { name: "Importance" }).fill("11");
  await expect(tool).toContainText("L'importance doit être comprise entre 0,1 et 10.");
  await start.getByRole("textbox", { name: "Importance" }).fill("2,5");
  await start.keyboard.press("Enter");

  const weight = button(start, "Cas 1");
  const shock = button(start, "Choc latéral × 2,5");
  await expect(shock).toHaveAttribute("aria-current", "true");
  await expect(checks(start)).not.toContainText(SINGLE);
  await expect(viewer(start)).not.toContainText("10 kg"); // faint, without its force

  // The empty case is named, and leads to a load of its own.
  await checks(start).getByRole("button", { name: /Choc latéral n'a aucun effort/ }).click();
  await expect(panel(start, "Nouvel effort")).toContainText("Cas de charge : Choc latéral");
  await clickAt(start, END);
  await start.keyboard.type("3");
  await start.getByRole("radio", { name: "Selon Y" }).click();
  await start.keyboard.press("Enter");
  await ready(start);
  await expect(tree(start).getByRole("list", { name: "Choc latéral" })).toContainText("Effort 2 3 kg");
  await expect(viewer(start)).toContainText("3 kg");

  await weight.click();
  await expect(weight).toHaveAttribute("aria-current", "true");
  await expect(viewer(start)).toContainText("10 kg");
  await expect(viewer(start)).not.toContainText("3 kg");

  const loads = [{ load_cases: [{ loads: [{ number: 1 }] }, { name: "Choc latéral", weight: 2.5, loads: [{ number: 2 }] }] }];
  await expect.poll(() => [studyOf(app)]).toMatchObject(loads);
  const before = studyOf(app);
  await app.restart();
  await button(start, "Ouvrir bracket").click({ timeout: 10_000 });
  await openStep(start, "Étude");
  await ready(start);
  await expect(weight).toHaveAttribute("aria-current", "true");
  await expect(shock).toBeVisible();
  expect(studyOf(app)).toEqual(before);
});

test("cases are renamed, copied and deleted, and one always stays", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  await openStudy(app, start, parts("bracket.step"));
  await press10kg(start);
  const remove = button(start, "Supprimer Cas 1");
  await expect(remove).toHaveAttribute("aria-disabled", "true");
  await remove.hover();
  await expect(start.getByRole("tooltip")).toContainText("Une étude garde au moins un cas de charge.");

  await button(start, "Cas 1").click({ button: "right" });
  await start.getByRole("menuitem", { name: "Dupliquer Cas 1" }).click();
  await expect(button(start, "Cas 2")).toHaveAttribute("aria-current", "true");
  await expect(tree(start).getByRole("list", { name: "Cas 2" })).toContainText("Effort 2 10 kg");

  // A copy lives its own life.
  await button(start, /^Effort 2/).dblclick();
  await start.keyboard.type("4");
  await start.keyboard.press("Enter");
  await expect(button(start, /^Effort 2 4 kg/)).toBeVisible();
  await expect(button(start, /^Effort 1 10 kg/)).toBeVisible();

  await button(start, "Cas 2").dblclick();
  await expect(panel(start, "Cas 2")).toBeVisible();
  await start.keyboard.type("Serrage");
  await start.keyboard.press("Enter");
  await expect(button(start, "Serrage")).toHaveAttribute("aria-current", "true");

  // Deleting takes the loads away, and one Ctrl + Z brings everything back.
  await start.keyboard.press("Escape");
  await button(start, "Serrage").click();
  await start.keyboard.press("Delete");
  await expect(button(start, "Serrage")).toHaveCount(0);
  await expect(button(start, /^Effort 2/)).toHaveCount(0);
  await expect(button(start, "Cas 1")).toHaveAttribute("aria-current", "true");
  await start.keyboard.press("Control+z");
  await expect(button(start, "Serrage")).toBeVisible();
  await expect(button(start, /^Effort 2 4 kg/)).toBeVisible();

  // A new load joins the case that is shown, even if it changes while the tool is open.
  await button(start, "Cas 1").click();
  await button(start, "Effort").click();
  await clickAt(start, PLATE);
  await start.keyboard.type("1");
  await button(start, "Serrage").click();
  await expect(panel(start, "Nouvel effort")).toContainText("Cas de charge : Serrage");
  await start.keyboard.press("Enter");
  await expect(tree(start).getByRole("list", { name: "Serrage" })).toContainText("Effort 3 1 kg");
  await expect.poll(() => studyOf(app).load_cases.map(({ loads }) => loads.length)).toEqual([1, 2]);
});

test("nothing stays in French about the load cases in English", async ({ app, start, parts }) => {
  const french = /[éèêàçù]|\b(effort|cas|charge|nom|afficher|dupliquer|aucun)\b/i;
  const isEnglish = async () => expect(await start.locator("body").innerText()).not.toMatch(french);
  await openStudy(app, start, parts("bracket.step"));
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await button(start, "Load case").click();
  await expect(panel(start, "New load case")).toContainText("It changes neither the loads nor the check of the strength.");
  await expect(start.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Case 2");
  await start.getByRole("textbox", { name: "Importance" }).fill("0");
  await expect(panel(start, "New load case")).toContainText("The importance must be between 0.1 and 10.");
  await isEnglish();
  await start.getByRole("textbox", { name: "Name", exact: true }).fill(" ");
  await isEnglish();
  await start.getByRole("textbox", { name: "Name", exact: true }).fill("Case 2");
  await start.getByRole("textbox", { name: "Importance" }).fill("0.5");
  await start.keyboard.press("Enter");
  await button(start, "Case 2 × 0.5").click({ button: "right" });
  await expect(start.getByRole("menuitem")).toHaveText([
    "Show Case 2 in the view",
    "Edit Case 2",
    "Duplicate Case 2",
    "Delete Case 2",
  ]);
  await isEnglish();

  // A usual name follows the language: only the names that were typed are kept.
  await start.keyboard.press("Escape");
  await start.getByRole("button", { name: "Switch to French" }).click();
  await expect(button(start, "Cas 2 × 0,5")).toBeVisible();
});
