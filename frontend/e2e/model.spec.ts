import { expect, open, readCamera, test } from "./fixtures";
import { chooseFile, dropFile, importPart, message, onScreen, properties, settled, viewer } from "./parts";

test("a part is imported with the button, framed and measured", async ({ home, parts }) => {
  await viewer(home).hover();
  await home.mouse.wheel(0, 1200); // whatever the view shows, the new part is framed
  await settled(home);
  const before = await readCamera(home);
  const shown = (await viewer(home).getAttribute("data-part")) ?? "";
  const [chooser] = await Promise.all([
    home.waitForEvent("filechooser"),
    home.getByRole("button", { name: "Importer un STEP" }).click(),
  ]);
  await chooser.setFiles(parts("drilled_block.step"));
  await expect(properties(home)).toContainText("drilled_block.step");
  await expect(viewer(home)).not.toHaveAttribute("data-part", shown); // the view gets the part after the panel
  await settled(home);

  await expect(properties(home)).toContainText("80 × 40 × 20 mm");
  await expect(properties(home)).toContainText(/Volume6\d,\d{3} cm³/);
  await expect(properties(home)).toContainText("Perçages6");
  await expect(home.getByRole("region", { name: "Navigateur" })).toContainText("drilled_block.step");
  const after = await readCamera(home);
  expect(after.distance).toBeLessThan(before.distance);
  expect(after.azimuth).toBeCloseTo(before.azimuth, 3);
  expect(after.target).toEqual([0, 0, 0]);

  // The step that comes next does not ask for a model any more.
  await home.getByRole("button", { name: "Étude", exact: true }).hover();
  await expect(home.getByRole("tooltip")).toContainText("prochaine version");
});

test("a part keeps the position it has in Fusion, however far", async ({ home, parts }) => {
  await importPart(home, parts("far_away.step"));
  expect((await readCamera(home)).target).toEqual([100_000, -50_000, 20_000]);
  await expect(properties(home)).toContainText("10 × 20 × 30 mm");
});

test("a file dropped in the view is imported, and ignored elsewhere", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  const address = home.url();
  await dropFile(home.getByRole("region", { name: "Navigateur" }), parts("bracket.step"));
  await home.waitForTimeout(500);
  expect(home.url()).toBe(address);
  await expect(properties(home)).toContainText("drilled_block.step");
  await dropFile(viewer(home), parts("bracket.step"));
  await expect(properties(home)).toContainText("bracket.step");
  await expect(properties(home)).toContainText("60 × 40 × 50 mm");
});

test("the display modes change the picture only", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  const camera = await readCamera(home);
  const pictures = new Set<string>();
  for (const mode of ["Ombré", "Transparent", "Avec arêtes"]) {
    const button = home.getByRole("button", { name: mode, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await home.mouse.move(5, 5); // no tooltip over the picture
    await home.waitForTimeout(200);
    pictures.add((await viewer(home).screenshot()).toString("base64"));
  }
  expect(pictures.size).toBe(3);
  expect(await readCamera(home)).toEqual(camera);
});

test("a refused file says what to do and keeps the part", async ({ home, parts }) => {
  await importPart(home, parts("bracket.step"));
  const shown = await viewer(home).getAttribute("data-part");
  const problems = {
    "mesh.stl": "triangles",
    "text.step": "illisible",
    "truncated.step": "illisible",
    // The kernel finds no solid in these three: the message helps with each of them.
    "open_shell.step": "cousez",
    "sketch.step": "esquisse",
    "damaged.step": "exportez-le de nouveau",
  };
  for (const [name, text] of Object.entries(problems)) {
    await chooseFile(home, parts(name));
    await expect(message(home), name).toContainText(text);
    await expect(message(home)).toContainText("Fusion");
    await message(home).getByRole("button", { name: "Fermer" }).click();
    await expect(message(home)).toHaveCount(0);
  }
  await expect(viewer(home)).toHaveAttribute("data-part", shown ?? "");
  await importPart(home, parts("fillets.step"));
  await expect(message(home)).toHaveCount(0);
});

test("one solid among several is chosen in the list or in the view", async ({ home, parts }) => {
  await importPart(home, parts("bracket.step"));
  await importPart(home, parts("two_solids.step"));
  const panel = home.getByRole("region", { name: "Choisir un solide" });
  const [block, square] = [panel.getByRole("radio", { name: "Bloc" }), panel.getByRole("radio", { name: "Équerre" })];
  await expect(panel.getByRole("radio").first()).toHaveAccessibleName(/Bloc.*20 × 12 × 10 mm.*2,4 cm³/);
  const ok = panel.getByRole("button", { name: "OK" });
  await expect(ok).toHaveAttribute("aria-disabled", "true");

  // From the view to the list.
  const top = await onScreen(home, [0, 0, 5]);
  await home.mouse.move(top.x, top.y);
  await expect(panel.locator("[data-hovered=true]")).toContainText("Équerre");
  await home.mouse.click(top.x, top.y);
  await expect(square).toBeChecked();

  // From the list to the view.
  await home.mouse.move(5, 5);
  const before = await viewer(home).screenshot();
  await panel.getByText("Bloc").hover();
  await home.waitForTimeout(200);
  expect((await viewer(home).screenshot()).equals(before)).toBe(false);
  await panel.getByText("Bloc").click();
  await expect(block).toBeChecked();
  await ok.click();
  await expect(properties(home)).toContainText("20 × 12 × 10 mm");
  await settled(home);
  expect((await readCamera(home)).target).toEqual([30, 0, 0]);
});

test("a solid lost by a damaged file does not go unnoticed", async ({ home, parts }) => {
  await importPart(home, parts("two_solids.step"));
  await expect(home.getByRole("button", { name: "OK" })).toBeVisible();
  await home.getByRole("button", { name: "Annuler", exact: true }).click();

  // The same file without one of its lines: there is nothing left to choose from.
  await importPart(home, parts("lost_solid.step"));
  await expect(properties(home)).toContainText("20 × 12 × 10 mm");
  await expect(properties(home)).toContainText("exportez-le de nouveau depuis Fusion");

  await importPart(home, parts("bracket.step"));
  await expect(properties(home)).not.toContainText("exportez-le de nouveau");
});

test("the choice of a solid answers to the keyboard, and can be given up", async ({ home, parts }) => {
  await importPart(home, parts("bracket.step"));
  await importPart(home, parts("two_solids.step"));
  const panel = home.getByRole("region", { name: "Choisir un solide" });
  // One step at a time: the navigation mode first.
  await home.getByRole("button", { name: "Tourner" }).click();
  await home.keyboard.press("Escape");
  await expect(viewer(home)).toHaveAttribute("data-mode", "select");
  await home.waitForTimeout(300);
  await expect(panel).toBeVisible();
  await home.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(properties(home)).toContainText("bracket.step");

  await importPart(home, parts("two_solids.step"));
  await home.keyboard.press("Enter"); // nothing is chosen yet
  await panel.getByRole("radio", { name: "Bloc" }).focus();
  await home.keyboard.press("ArrowDown");
  await expect(panel.getByRole("radio", { name: "Équerre" })).toBeChecked();
  await home.keyboard.press("Enter");
  await expect(properties(home)).toContainText("10 × 10 × 10 mm");
});

test("a doubtful size is kept, or corrected with the unit of the drawing", async ({ home, parts }) => {
  await importPart(home, parts("tiny.step"));
  await expect(message(home)).toContainText("0,5 × 0,3 × 0,2 mm");
  await message(home).getByRole("button", { name: "pouces" }).click();
  await expect(properties(home)).toContainText("12,7 × 7,62 × 5,08 mm");
  await expect(message(home)).toHaveCount(0);

  await importPart(home, parts("huge.step"));
  await message(home).getByRole("button", { name: "Garder cette taille" }).click();
  await expect(message(home)).toHaveCount(0);
  await expect(properties(home)).toContainText(/2\s000 × 1\s000 × 500 mm/);
});

for (const [name, holes] of [["plate_200", 196], ["plate_500", 484]] as const) {
  const title = `${name} is shown in less than 5 s, even by an engine that has just started`;
  test(title, { tag: "@alone" }, async ({ app, home, parts }) => {
    await importPart(home, parts("bracket.step"));
    app.killWorker();
    await expect(home.getByRole("region", { name: "État", exact: true })).toContainText("Moteur prêt");
    const start = Date.now();
    await chooseFile(home, parts(`${name}.step`));
    await expect(viewer(home)).not.toHaveAttribute("data-part", await viewer(home).getAttribute("data-part") ?? "", { timeout: 15_000 });
    const duration = Date.now() - start;
    console.log(`${name}: ${duration} ms`);
    expect(duration).toBeLessThan(5000);
    await expect(properties(home)).toContainText(`Perçages${holes}`);
  });
}

test("an import is followed and cancelled in the status bar", async ({ app, home, parts }) => {
  await importPart(home, parts("bracket.step"));
  const status = home.getByRole("region", { name: "État", exact: true });
  app.killWorker(); // the next one loads the CAD kernel again: time to press the button
  await expect(status).toContainText("Moteur prêt");
  await chooseFile(home, parts("plate_500.step"));
  await expect(home.getByRole("progressbar", { name: "Import" })).toBeVisible();
  const start = Date.now();
  await status.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(status).toContainText("Annulé");
  expect(Date.now() - start).toBeLessThan(2000);
  await expect(properties(home)).toContainText("bracket.step");
  await importPart(home, parts("fillets.step"));
});

test("the part is still there after a reload and in another tab", async ({ app, home, parts }) => {
  await importPart(home, parts("bracket.step"));
  await home.reload();
  await expect(viewer(home)).toHaveAttribute("data-part", /./);
  await expect(properties(home)).toContainText("bracket.step");
  const other = await home.context().newPage();
  await open(app, other);
  await expect(properties(other)).toContainText("bracket.step");
  await importPart(other, parts("fillets.step"));
  await expect(properties(home)).toContainText("fillets.step");
});

test("the part stays visible while the engine is stopped", async ({ app, home, parts }) => {
  test.setTimeout(40_000);
  await importPart(home, parts("bracket.step"));
  await app.stop();
  const button = home.getByRole("button", { name: "Importer un STEP" });
  await expect(button).toHaveAttribute("aria-disabled", "true", { timeout: 10_000 });
  await expect(properties(home)).toContainText("bracket.step");
  await expect(viewer(home)).toHaveAttribute("data-part", /./);
  await dropFile(viewer(home), parts("fillets.step"));
  await expect(message(home)).toContainText("Le moteur ne répond pas");
  await app.restart();
  // The engine that starts has nothing open: the project is on the home screen, with the others.
  await expect(home.getByRole("region", { name: "Accueil" })).toBeVisible({ timeout: 10_000 });
  await expect(viewer(home)).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-disabled", "false");
});

test("nothing stays in French once the interface is in English", async ({ home, parts }) => {
  await importPart(home, parts("huge.step"));
  await home.getByRole("button", { name: "Passer en anglais" }).click();
  const page = home.locator("body");
  await expect(page).toContainText("2,000 × 1,000 × 500 mm");
  await chooseFile(home, parts("mesh.stl"));
  await expect(home.getByRole("alert").filter({ hasText: "Export the part" })).toBeVisible();
  const french = /[éèêàçù]|\b(pièce|fichier|perçages|vue|pouces|garder)\b/i;
  expect(await page.innerText()).not.toMatch(french);
  await chooseFile(home, parts("two_solids.step"));
  await expect(home.getByRole("region", { name: "Choose a solid" })).toContainText("2.4 cm³");
});
