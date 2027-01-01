import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { expect, type RunningApp, test } from "./fixtures";
import { chooseFile, dropFile, properties, settled, viewer } from "./parts";

const homeScreen = (page: Page) => page.getByRole("region", { name: "Accueil" });
const bar = (page: Page) => page.getByRole("region", { name: "Application", exact: true });
const status = (page: Page) => page.getByRole("region", { name: "État", exact: true });
const cards = (page: Page) => homeScreen(page).getByRole("listitem");
const card = (page: Page, name: string) => homeScreen(page).getByRole("button", { name: `Ouvrir ${name}`, exact: true });
const note = (page: Page) => page.getByRole("textbox", { name: "Note du projet" });
const saved = (page: Page) => expect(status(page)).toContainText("Enregistré");
const opened = async (page: Page, name: string) => {
  await expect(bar(page)).toContainText(name, { timeout: 15_000 });
  await expect(viewer(page)).toHaveAttribute("data-part", /./);
};
const goHome = async (page: Page) => {
  await bar(page).getByRole("button", { name: "Projet" }).click();
  await page.getByRole("menuitem", { name: "Revenir à l'accueil" }).click();
  await expect(homeScreen(page)).toBeVisible();
};
const projectFile = (app: RunningApp, name: string) => join(app.projectsDir, name, "project.json");
const act = async (page: Page, button: string, action: string) => {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: action }).click();
};
const dialog = (page: Page) => page.getByRole("dialog");
/** What went to the folder that stands for the recycle bin in a trial. */
const recycled = (app: RunningApp) => {
  const folder = join(app.dataDir, "recycled");
  return existsSync(folder) ? readdirSync(folder).map((name) => join(folder, name)) : [];
};
const thumbnail = (app: RunningApp, name: string) => join(app.projectsDir, name, "thumbnail.png");
const drawn = (app: RunningApp, name: string) => expect.poll(() => existsSync(thumbnail(app, name))).toBe(true);
/** What the picture of a project shows: how many points on its border, which part of it is covered, and all of it. */
const picture = async (page: Page, name: string) => {
  const image = card(page, name).locator("img");
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(320);
  return image.evaluate((element: HTMLImageElement) => {
    const { naturalWidth: width, naturalHeight: height } = element;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.drawImage(element, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    let [onBorder, covered] = [0, 0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[4 * (y * width + x) + 3] === 0) continue;
        covered += 1;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) onBorder += 1;
      }
    }
    return { onBorder, covered: covered / (width * height), content: canvas.toDataURL() };
  });
};
/** The user comes back to the browser from another window. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("focus")));

test("the first import creates a project, found again after the application was killed", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  await expect(homeScreen(start)).toContainText("Aucun projet pour l'instant");
  await expect(start.getByRole("region", { name: "Étapes" })).toHaveCount(0);
  const [chooser] = await Promise.all([
    start.waitForEvent("filechooser"),
    start.getByRole("button", { name: "Importer un STEP" }).click(),
  ]);
  await chooser.setFiles(parts("drilled_block.step"));
  await opened(start, "drilled_block");
  await saved(start);
  await expect(properties(start)).toContainText("Perçages6");

  await note(start).fill("Support du garage");
  await expect(status(start)).toContainText("Enregistrement…");
  await saved(start);
  await app.restart(); // killed, as from the task manager

  await expect(homeScreen(start)).toBeVisible({ timeout: 10_000 });
  await expect(cards(start).first()).toContainText("drilled_block");
  await expect(cards(start).first()).toContainText("Support du garage");
  await card(start, "drilled_block").click();
  await opened(start, "drilled_block");
  await expect(note(start)).toHaveValue("Support du garage");
  await expect(properties(start)).toContainText("80 × 40 × 20 mm");
  await expect(properties(start)).toContainText("Perçages6");
  await saved(start);
});

test("a dropped file creates a project, and a refused one creates nothing", async ({ app, start, parts }) => {
  await dropFile(homeScreen(start).getByText("Aucun projet"), parts("mesh.stl"));
  await expect(start.getByRole("alert")).toContainText("triangles");
  await start.getByRole("button", { name: "Fermer" }).click();
  await chooseFile(start, parts("truncated.step"));
  await expect(start.getByRole("alert").first()).toContainText("illisible");
  await expect(homeScreen(start)).toContainText("Aucun projet pour l'instant");
  expect(existsSync(app.projectsDir)).toBe(false);
  await dropFile(homeScreen(start).getByText("Aucun projet"), parts("bracket.step"));
  await opened(start, "bracket");
  await expect(start.getByRole("alert")).toHaveCount(0);
});

test("a solid is chosen before there is a project, then found again with its unit", async ({ app, start, parts }) => {
  await chooseFile(start, parts("two_solids.step"));
  const panel = start.getByRole("region", { name: "Choisir un solide" });
  await panel.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(homeScreen(start)).toContainText("Aucun projet pour l'instant");
  expect(existsSync(app.projectsDir)).toBe(false);

  await chooseFile(start, parts("two_solids.step"));
  await panel.getByRole("radio", { name: "Bloc" }).check();
  await panel.getByRole("button", { name: "OK" }).click();
  await opened(start, "two_solids");
  await goHome(start);
  await card(start, "two_solids").click();
  await expect(properties(start)).toContainText("20 × 12 × 10 mm");
  await expect(panel).toHaveCount(0);

  await chooseFile(start, parts("tiny.step"));
  await start.getByRole("alert").getByRole("button", { name: "pouces" }).click();
  await expect(properties(start)).toContainText("12,7 × 7,62 × 5,08 mm");
  await goHome(start);
  await card(start, "tiny").click();
  await expect(properties(start)).toContainText("12,7 × 7,62 × 5,08 mm");
  await expect(start.getByRole("alert")).toHaveCount(0);
});

test("going home saves the last words, and another import leaves the project alone", async ({ start, parts }) => {
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  await note(start).fill("dernier mot");
  await goHome(start); // at once
  await expect(cards(start).first()).toContainText("dernier mot");

  await card(start, "bracket").click();
  await opened(start, "bracket");
  await note(start).fill("encore un");
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket (2)");
  await expect(note(start)).toHaveValue("");
  await goHome(start);
  await expect(cards(start)).toHaveCount(2);
  await expect(cards(start).first()).toContainText("bracket (2)");
  await expect(cards(start).last()).toContainText("encore un");
  // The whole card opens the project, whatever the length of its texts.
  const [whole, button] = [await cards(start).last().boundingBox(), await card(start, "bracket").boundingBox()];
  expect(button?.width).toBeGreaterThan((whole?.width ?? 0) - 4);
  expect(button?.height).toBeGreaterThan((whole?.height ?? 0) - 4);
});

test("damaged projects are explained, and do not disturb the others", async ({ app, start, parts }) => {
  for (const name of ["vide", "coupé", "sans pièce", "futur", "remplacé", "sain"]) {
    await app.createProject(parts("bracket.step"), `${name}.step`);
  }
  await app.call("DELETE", "project");
  const content = readFileSync(projectFile(app, "coupé"), "utf-8");
  writeFileSync(projectFile(app, "vide"), "");
  writeFileSync(projectFile(app, "coupé"), content.slice(0, 200));
  rmSync(join(app.projectsDir, "sans pièce", "model.step"));
  writeFileSync(projectFile(app, "futur"), content.replace('"schema_version": 2', '"schema_version": 99'));
  writeFileSync(join(app.projectsDir, "remplacé", "model.step"), "ISO-10303-21;");
  await comeBack(start);

  const reason = (name: string) => cards(start).filter({ has: start.getByText(name, { exact: true }) });
  await expect(reason("vide")).toContainText("project.json");
  await expect(reason("coupé")).toContainText("project.json");
  await expect(reason("coupé")).toContainText("importez le fichier model.step");
  await expect(reason("sans pièce")).toContainText("model.step");
  await expect(reason("futur")).toContainText("Mettez l'application à jour");
  await expect(homeScreen(start).getByRole("button", { name: /^Ouvrir (?!le dossier)/ })).toHaveCount(2);

  let shown: unknown;
  await start.route("**/api/projects/show", async (route) => {
    shown = route.request().postDataJSON(); // the real call would open a window on this PC
    await route.fulfill({ status: 204 });
  });
  await reason("vide").getByRole("button", { name: "Ouvrir le dossier du projet" }).click();
  await expect.poll(() => shown).toEqual({ name: "vide" });

  // Only its opening can tell that this one has another part.
  await card(start, "remplacé").click();
  await expect(start.getByRole("alert").first()).toContainText("Le projet n'a pas été ouvert");
  await expect(start.getByRole("alert").first()).toContainText("model.step");
  await card(start, "sain").click();
  await opened(start, "sain");
  await expect(start.getByRole("alert")).toHaveCount(0);

  // What the message advises.
  await goHome(start);
  await chooseFile(start, join(app.projectsDir, "coupé", "model.step"));
  await opened(start, "model");
});

test("projects are renamed, duplicated and deleted on the home screen", async ({ app, start, parts }) => {
  for (const name of ["Bride", "Équerre"]) await app.createProject(parts("bracket.step"), `${name}.step`);
  await app.call("DELETE", "project");
  await expect(cards(start)).toHaveCount(2);

  await act(start, "Actions pour Équerre", "Renommer…");
  const field = dialog(start).getByRole("textbox", { name: "Nom du projet" });
  await expect(field).toBeFocused();
  for (const [name, reason] of [
    ["", "Donnez un nom"],
    ["a/b", "Le caractère « / » est interdit"],
    ["CON", "Windows réserve le nom « CON »"],
    ["essai.", "ne peut pas finir par un point"],
    ["x".repeat(101), "100 caractères au plus"],
    ["BRIDE", "« BRIDE » est déjà pris"],
  ] as const) {
    await field.fill(name);
    await start.keyboard.press("Enter");
    await expect(dialog(start)).toContainText(reason);
    await expect(field).toHaveValue(name);
  }
  expect(readdirSync(app.projectsDir).sort()).toEqual(["Bride", "Équerre"]);
  await field.fill("Support mural");
  await start.keyboard.press("Enter");
  await expect(dialog(start)).toHaveCount(0);
  await expect(card(start, "Support mural")).toBeVisible();
  await expect(card(start, "Équerre")).toHaveCount(0);

  await act(start, "Actions pour Support mural", "Dupliquer");
  await expect(card(start, "Support mural (2)")).toBeVisible();
  expect(readFileSync(projectFile(app, "Support mural (2)"))).toEqual(readFileSync(projectFile(app, "Support mural")));

  const before = recycled(app).length;
  await act(start, "Actions pour Support mural (2)", "Supprimer…");
  await expect(dialog(start)).toContainText("Supprimer « Support mural (2) » ?");
  await start.keyboard.press("Enter"); // no answer has been pointed at
  await start.keyboard.press("Escape");
  await expect(dialog(start)).toHaveCount(0);
  await expect(start.getByRole("button", { name: "Actions pour Support mural (2)" })).toBeFocused();
  await expect(cards(start)).toHaveCount(3);
  await act(start, "Actions pour Support mural (2)", "Supprimer…");
  await dialog(start).getByRole("button", { name: "Supprimer" }).click();
  await expect(cards(start)).toHaveCount(2);
  expect(recycled(app)).toHaveLength(before + 1);
  expect(readdirSync(app.projectsDir).sort()).toEqual(["Bride", "Support mural"]);

  // A damaged one can be put away too, but not multiplied.
  writeFileSync(projectFile(app, "Bride"), "");
  await comeBack(start);
  await expect(homeScreen(start)).toContainText("est endommagé");
  await start.getByRole("button", { name: "Actions pour Bride" }).click();
  await expect(start.getByRole("menuitem", { name: "Dupliquer" })).toHaveAttribute("aria-disabled", "true");
  await start.getByRole("menuitem", { name: "Supprimer…" }).click();
  await dialog(start).getByRole("button", { name: "Supprimer" }).click();
  await expect(cards(start)).toHaveCount(1);
});

test("the open project is renamed, duplicated and deleted from its menu", async ({ app, start, parts }) => {
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  const other = await start.context().newPage();
  await other.goto(app.url);
  await opened(other, "bracket");
  await start.bringToFront(); // Edge hardly draws a hidden tab: each click would wait for 2 s

  await note(start).fill("écrit juste avant");
  await act(start, "Projet", "Renommer…"); // not saved yet
  await start.keyboard.type("Équerre");
  await start.keyboard.press("Enter");
  await expect(bar(start)).toContainText("Équerre");
  await expect(bar(other)).toContainText("Équerre");
  await expect(note(start)).toHaveValue("écrit juste avant");
  await saved(start);
  await expect.poll(() => readFileSync(projectFile(app, "Équerre"), "utf-8")).toContain("écrit juste avant");
  expect(existsSync(join(app.projectsDir, "bracket"))).toBe(false);

  await note(start).fill("dans la copie aussi");
  await act(start, "Projet", "Dupliquer");
  const notice = start.getByRole("region", { name: "Vue 3D" }).getByRole("status").filter({ hasText: "Copie créée" });
  await expect(notice).toContainText("Équerre (2)");
  await expect(bar(start)).not.toContainText("(2)");
  expect(readFileSync(projectFile(app, "Équerre (2)"), "utf-8")).toContain("dans la copie aussi");
  await note(start).fill("dernier mot");
  await notice.getByRole("button", { name: "Fermer" }).click();
  await expect(notice).toHaveCount(0);

  await act(start, "Projet", "Supprimer…");
  await expect(dialog(start)).toContainText("il sera enregistré, puis fermé");
  await dialog(start).getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(bar(start)).toContainText("Équerre");
  const before = recycled(app);
  await act(start, "Projet", "Supprimer…");
  await dialog(start).getByRole("button", { name: "Supprimer" }).click();
  await expect(homeScreen(start)).toBeVisible();
  await expect(homeScreen(other)).toBeVisible();
  await expect(cards(start)).toHaveCount(1);
  await expect(card(start, "Équerre (2)")).toBeVisible();
  const [thrown] = recycled(app).filter((folder) => !before.includes(folder));
  expect(readFileSync(join(thrown ?? "", "project.json"), "utf-8")).toContain("dernier mot");
  await other.close();
});

test("a folder copied by hand is there when the user comes back", async ({ app, start, parts }) => {
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  await note(start).fill("copiée");
  await goHome(start);
  cpSync(join(app.projectsDir, "bracket"), join(app.projectsDir, "bracket - Copie"), { recursive: true });
  await comeBack(start);
  await card(start, "bracket - Copie").click();
  await opened(start, "bracket - Copie");
  await expect(note(start)).toHaveValue("copiée");
  await expect(properties(start)).toContainText("60 × 40 × 50 mm");
});

test("every tab shows the same project, even after a reload", async ({ app, start, parts }) => {
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  const other = await start.context().newPage();
  await other.goto(app.url);
  await opened(other, "bracket");
  await note(other).fill("écrit à côté");
  await expect(note(start)).toHaveValue("écrit à côté");
  await start.reload();
  await opened(start, "bracket");
  await expect(note(start)).toHaveValue("écrit à côté");
  await goHome(other);
  await expect(homeScreen(start)).toBeVisible();
  await card(start, "bracket").click();
  await opened(other, "bracket");
  await other.close();
});

test("the projects are kept in the folder chosen in the settings", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  const chosen = join(app.dataDir, "Mes projets 3D");
  rmSync(chosen, { recursive: true, force: true });
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  await note(start).fill("reste ici"); // not saved yet
  await start.getByRole("button", { name: "Réglages" }).click();
  await start.getByRole("menuitem", { name: "Emplacement des projets…" }).click();
  const panel = start.getByRole("region", { name: "Emplacement des projets" });
  await expect(panel).toContainText(app.projectsDir);
  await expect(panel).toContainText("Le projet ouvert sera enregistré puis fermé.");
  const field = panel.getByRole("textbox", { name: "Autre dossier" });
  await field.fill("Projets");
  await field.press("Enter");
  await expect(panel.getByRole("alert")).toContainText("« Projets » n'est pas un chemin complet");
  await expect(bar(start)).toContainText("bracket");

  await field.fill(`"${chosen}"`); // as the explorer copies it
  await panel.getByRole("button", { name: "Utiliser ce dossier" }).click();
  await expect(homeScreen(start)).toContainText("Aucun projet pour l'instant");
  await expect(panel).toContainText(chosen);
  await expect(panel.getByRole("status")).toContainText("Emplacement changé");
  expect(JSON.parse(readFileSync(projectFile(app, "bracket"), "utf-8"))).toMatchObject({ note: "reste ici" });

  await chooseFile(start, parts("fillets.step"));
  await opened(start, "fillets");
  await saved(start);
  expect(existsSync(join(chosen, "fillets", "model.step"))).toBe(true);
  await app.restart();
  await expect(homeScreen(start)).toBeVisible({ timeout: 10_000 });
  await expect(cards(start)).toHaveCount(1);
  await expect(card(start, "fillets")).toBeVisible();

  // An unplugged disk, or a folder renamed by hand. Windows refuses while a picture is still read in it.
  await expect(() => renameSync(chosen, `${chosen} - absent`)).toPass({ timeout: 5000 });
  await comeBack(start);
  await expect(homeScreen(start).getByRole("alert")).toContainText("est inaccessible");
  await panel.getByRole("button", { name: "Fermer" }).click();
  await homeScreen(start).getByRole("button", { name: "Emplacement des projets…" }).click();
  await panel.getByRole("button", { name: "Revenir à l'emplacement par défaut" }).click();
  await expect(card(start, "bracket")).toBeVisible();
  await expect(homeScreen(start).getByRole("alert")).toHaveCount(0);
  await expect(panel).toContainText("C'est l'emplacement par défaut.");
  expect(existsSync(join(`${chosen} - absent`, "fillets", "model.step"))).toBe(true);
});

test("an opening is followed and cancelled in the status bar", async ({ app, start, parts }) => {
  await app.createProject(parts("plate_500.step"));
  await app.call("DELETE", "project");
  app.killWorker(); // the next one loads the CAD kernel again: time to press the button
  await expect(status(start)).toContainText("Moteur prêt");
  await card(start, "plate_500").click();
  await expect(start.getByRole("progressbar", { name: "Ouverture" })).toBeVisible();
  await expect(card(start, "plate_500")).toHaveAttribute("aria-disabled", "true");
  await status(start).getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(status(start)).toContainText("Annulé");
  await expect(homeScreen(start)).toBeVisible();
  await expect(card(start, "plate_500")).toHaveAttribute("aria-disabled", "false");
});

test("a project whose folder has disappeared is explained, and can be left", async ({ app, start, parts }) => {
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  await saved(start);
  await drawn(app, "bracket"); // Windows refuses to delete a folder in which the picture is being written
  rmSync(join(app.projectsDir, "bracket"), { recursive: true });
  await note(start).fill("nulle part");
  await expect(status(start).getByRole("alert")).toContainText("Non enregistré : Le dossier du projet « bracket » a disparu");
  await bar(start).getByRole("button", { name: "Projet" }).click();
  await start.getByRole("menuitem", { name: "Revenir à l'accueil" }).click();
  const notice = start.getByRole("region", { name: "Vue 3D" }).getByRole("alert");
  await expect(notice).toContainText("Le projet est resté ouvert");
  await notice.getByRole("button", { name: "Fermer sans enregistrer" }).click();
  await expect(homeScreen(start)).toContainText("Aucun projet pour l'instant");
  expect(existsSync(join(app.projectsDir, "bracket"))).toBe(false);
});

test("each project is known by the picture of its part", async ({ app, start, parts }) => {
  await chooseFile(start, parts("drilled_block.step"));
  await opened(start, "drilled_block");
  await drawn(app, "drilled_block");
  // While the next one is read, the view still shows this part: it must not become its picture.
  await chooseFile(start, parts("bracket.step"));
  await opened(start, "bracket");
  await drawn(app, "bracket");
  await chooseFile(start, parts("tiny.step"));
  await opened(start, "tiny");
  await drawn(app, "tiny");
  const before = statSync(thumbnail(app, "tiny")).mtimeMs;
  await start.getByRole("button", { name: "pouces" }).click();
  await expect(properties(start)).toContainText("12,7 × 7,62 × 5,08 mm");
  await expect.poll(() => existsSync(thumbnail(app, "tiny")) && statSync(thumbnail(app, "tiny")).mtimeMs > before).toBe(true);

  await goHome(start);
  const pictures = [];
  for (const name of ["drilled_block", "bracket", "tiny"]) pictures.push(await picture(start, name));
  for (const { onBorder, covered } of pictures) {
    expect(onBorder).toBe(0); // the whole part, and no grid behind it
    expect(covered).toBeGreaterThan(0.2);
    expect(covered).toBeLessThan(0.9);
  }
  expect(new Set(pictures.map(({ content }) => content)).size).toBe(3);
});

test("a project without a picture that can be read has an icon, until it is opened", async ({ app, start, parts }) => {
  await app.createProject(parts("bracket.step"));
  await opened(start, "bracket"); // the page shows it, and gives the picture
  await drawn(app, "bracket");
  await goHome(start);
  writeFileSync(thumbnail(app, "bracket"), "damaged");
  await comeBack(start);
  await expect(card(start, "bracket").locator("img")).toHaveCount(0);
  await expect(card(start, "bracket").locator("svg")).toBeVisible();
  await card(start, "bracket").click();
  await opened(start, "bracket");
  await expect.poll(() => statSync(thumbnail(app, "bracket")).size).toBeGreaterThan(1000);
  await goHome(start);
  expect((await picture(start, "bracket")).onBorder).toBe(0);
});

test("nothing stays in French on the home screen in English", async ({ app, start, parts }) => {
  const french = /[éèêàçù]|\b(projet|dossier|ouvrir|enregistr|fichier|pièce)\b/i;
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await expect(start.locator("body")).toContainText("No project yet");
  await start.getByRole("button", { name: "Settings" }).click();
  expect(await start.locator("body").innerText()).not.toMatch(french);
  await start.getByRole("menuitem", { name: "Projects location…" }).click();
  await expect(start.getByRole("region", { name: "Projects location" })).toContainText("default location");
  expect(await start.locator("body").innerText()).not.toMatch(french);
  await start.getByRole("region", { name: "Projects location" }).getByRole("button", { name: "Close" }).click();
  for (const name of ["one", "two", "three", "four"]) await app.createProject(parts("bracket.step"), `${name}.step`);
  await expect(start.getByRole("textbox", { name: "Project note" })).toBeVisible();
  await expect(start.getByRole("region", { name: "Status" })).toContainText("Saved");
  await act(start, "Project", "Duplicate");
  await expect(start.getByRole("status").filter({ hasText: "Copy created" })).toContainText("four (2)");
  await act(start, "Project", "Rename…");
  await start.keyboard.type("CON");
  await start.keyboard.press("Enter");
  await expect(dialog(start)).toContainText("CON");
  await expect(dialog(start).getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  expect(await start.locator("body").innerText()).not.toMatch(french);
  await start.keyboard.press("Escape");
  await act(start, "Project", "Delete…");
  expect(await start.locator("body").innerText()).not.toMatch(french);
  await start.keyboard.press("Escape");
  await app.call("DELETE", "project");
  writeFileSync(projectFile(app, "one"), "");
  rmSync(join(app.projectsDir, "two", "model.step"));
  writeFileSync(projectFile(app, "three"), '{"schema_version": 99}');
  await comeBack(start);
  await expect(start.getByRole("region", { name: "Home" })).toContainText("comes from a later version");
  await start.getByRole("button", { name: "Actions for three" }).click();
  expect(await start.locator("body").innerText()).not.toMatch(french);
});

test("a project of 500 faces opens in less than 5 s, even right after the start", { tag: "@alone" }, async ({ app, start, parts }) => {
  await app.createProject(parts("plate_500.step"));
  await app.call("DELETE", "project");
  app.killWorker();
  await expect(status(start)).toContainText("Moteur prêt");
  await expect(card(start, "plate_500")).toBeVisible();
  const begin = Date.now();
  await card(start, "plate_500").click();
  await expect(viewer(start)).toHaveAttribute("data-part", /./, { timeout: 15_000 });
  const duration = Date.now() - begin;
  console.log(`plate_500 opened: ${duration} ms`);
  expect(duration).toBeLessThan(5000);
  await settled(start);
  await expect(properties(start)).toContainText("Perçages484");
});

test("a hundred projects are listed with their pictures in less than 2 s", { tag: "@alone" }, async ({ app, start, parts }) => {
  await chooseFile(start, parts("drilled_block.step"));
  await opened(start, "drilled_block");
  await drawn(app, "drilled_block");
  await goHome(start);
  const folder = join(app.projectsDir, "drilled_block");
  for (let i = 2; i <= 100; i++) cpSync(folder, `${folder} (${i})`, { recursive: true });
  await start.goto("about:blank");
  const begin = Date.now();
  await start.goto(app.url);
  await expect(cards(start)).toHaveCount(100);
  const waiting = () =>
    start.evaluate(() => {
      const seen = [...document.querySelectorAll("li img")].filter((image) => image.getBoundingClientRect().top < innerHeight);
      const missing = seen.filter((image) => !(image as HTMLImageElement).complete || (image as HTMLImageElement).naturalWidth === 0);
      return seen.length === 0 ? "nothing yet" : missing.length;
    });
  await expect.poll(waiting, { intervals: [20] }).toBe(0);
  const duration = Date.now() - begin;
  console.log(`100 projects: ${duration} ms`);
  expect(duration).toBeLessThan(2000);
  await cards(start).last().scrollIntoViewIfNeeded(); // the others come when they are looked at
  await expect.poll(() => cards(start).last().locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(320);
});
