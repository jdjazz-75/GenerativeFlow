import type { Page } from "@playwright/test";

import { serveBigPart } from "./bigPart";
import { expect, open, readCamera, test, turnAndCountImages } from "./fixtures";
import { importPart, onScreen, properties, settled, viewer } from "./parts";

type Point = readonly [number, number, number];

/** In drilled_block and split_holes, seen from the start view: a wall that is visible inside each hole. */
const inHole = (x: number, y: number, radius: number): Point => [x - radius * Math.SQRT1_2, y + radius * Math.SQRT1_2, 9];
const LEFT_HOLE = inHole(-25, 0, 2.5);
const RIGHT_HOLE = inHole(25, 0, 2.5);
const TOP: Point = [-10, -15, 10];
const FRONT: Point = [10, -20, 0];
/** In fillets, between the boss and the rounded edge. */
const ROUNDED_TOP: Point = [20, 5, 10];

const browser = (page: Page) => page.getByRole("region", { name: "Navigateur" });
const holeRow = (page: Page, number: number) => browser(page).getByRole("button", { name: new RegExp(`^Perçage ${number}\\b`) });
const groupRow = (page: Page, diameter: string) => browser(page).getByRole("button", { name: `Ø ${diameter} mm` });
const nothingSelected = (page: Page) => expect(properties(page)).toContainText("Cliquez sur une face ou un perçage");

const similar = (page: Page) => properties(page).getByRole("button", { name: "Sélectionner les semblables" });
const tangent = (page: Page) => properties(page).getByRole("button", { name: "Étendre aux faces tangentes" });
const menu = (page: Page) => page.getByRole("menu", { name: "Actions sur la sélection" });
const menuItem = (page: Page, name: RegExp) => menu(page).getByRole("menuitem", { name });

async function rightClickAt(page: Page, point: Point) {
  const { x, y } = await onScreen(page, point);
  await page.mouse.click(x, y, { button: "right" });
}

async function clickAt(page: Page, point: Point, ...modifiers: "Control"[]) {
  const { x, y } = await onScreen(page, point);
  for (const key of modifiers) await page.keyboard.down(key);
  await page.mouse.click(x, y);
  for (const key of modifiers) await page.keyboard.up(key);
}

/** A corner of the view with neither the part nor the cube. */
async function clickInTheVoid(page: Page, button: "left" | "right" = "left") {
  const box = await viewer(page).boundingBox();
  if (!box) throw new Error("no viewer");
  await page.mouse.click(box.x + 200, box.y + 30, { button });
}

test("faces and holes are selected, added, removed and cleared", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await nothingSelected(home);

  await clickAt(home, LEFT_HOLE);
  await expect(properties(home)).toContainText("TypePerçageDiamètre5 mmLongueur20 mm");
  await clickAt(home, TOP);
  await expect(properties(home)).toContainText("TypePlan");
  await expect(properties(home)).not.toContainText("Diamètre");

  await clickAt(home, LEFT_HOLE, "Control");
  await expect(properties(home)).toContainText("Éléments2Aire totale");
  await clickAt(home, FRONT, "Control");
  await expect(properties(home)).toContainText("Éléments3");
  await clickAt(home, TOP, "Control");
  await clickAt(home, FRONT, "Control");
  await expect(properties(home)).toContainText("TypePerçage");

  await home.keyboard.press("Escape");
  await nothingSelected(home);
  await clickAt(home, FRONT);
  await expect(properties(home)).toContainText(/Aire1\s600 mm²/);
  await clickInTheVoid(home);
  await nothingSelected(home);
});

test("a hole cut in two halves is one item", async ({ home, parts }) => {
  await importPart(home, parts("split_holes.step"));
  await clickAt(home, RIGHT_HOLE);
  await expect(properties(home)).toContainText("TypePerçageDiamètre5 mmLongueur20 mmAire314,16 mm²");
});

test("the list of holes and the view show the same selection", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await expect(browser(home)).toContainText("Perçages (6)");
  await expect(groupRow(home, "5")).toContainText("× 3");

  // From the view to the list.
  const { x, y } = await onScreen(home, LEFT_HOLE);
  await home.mouse.move(x, y);
  await expect(browser(home).locator("li li [data-hovered=true]")).toHaveCount(1);
  await home.mouse.click(x, y);
  await expect(browser(home).locator("li li [aria-pressed=true]")).toHaveCount(1);
  await expect(groupRow(home, "5")).toHaveAttribute("aria-pressed", "mixed");

  // From the list to the view.
  await home.mouse.move(5, 5);
  await home.keyboard.press("Escape");
  await home.waitForTimeout(200);
  const before = await viewer(home).screenshot();
  await holeRow(home, 1).hover();
  await home.waitForTimeout(200);
  expect((await viewer(home).screenshot()).equals(before)).toBe(false);
  await groupRow(home, "5").click();
  await expect(properties(home)).toContainText("Éléments3");
  await clickAt(home, LEFT_HOLE, "Control");
  await expect(properties(home)).toContainText("Éléments2");
  await holeRow(home, 1).click({ modifiers: ["Control"] });
  await expect(properties(home)).toContainText("Éléments3");

  // Another part starts with nothing selected, and says when it has no hole.
  await importPart(home, parts("fillets.step"));
  await nothingSelected(home);
  await expect(browser(home)).toContainText("Aucun perçage reconnu");
});

test("the selection extends to similar holes and tangent faces", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await expect(similar(home)).toHaveAttribute("aria-disabled", "true");
  await similar(home).hover();
  await expect(home.getByRole("tooltip")).toHaveText("Sélectionnez d'abord un perçage.");

  await clickAt(home, LEFT_HOLE);
  await similar(home).click();
  await expect(properties(home)).toContainText("Éléments3"); // one of them is countersunk
  await expect(groupRow(home, "5")).toHaveAttribute("aria-pressed", "true");
  await expect(groupRow(home, "3")).toHaveAttribute("aria-pressed", "false");
  await expect(similar(home)).toHaveAttribute("aria-disabled", "true");

  // Only sharp edges around this face.
  await clickAt(home, TOP);
  await tangent(home).hover();
  await expect(home.getByRole("tooltip")).toHaveText("Aucune autre face ne prolonge la sélection sans arête vive.");
  await tangent(home).click({ force: true }); // greyed
  await expect(properties(home)).toContainText("TypePlan");

  await importPart(home, parts("fillets.step"));
  await clickAt(home, ROUNDED_TOP);
  await expect(properties(home)).toContainText("TypePlan");
  await tangent(home).click();
  await expect(properties(home)).toContainText("Éléments17"); // the top, the sides and their fillets
});

test("the right button offers to extend the selection", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await home.evaluate(() => {
    window.addEventListener("contextmenu", (event) => (document.body.dataset.browserMenu = String(!event.defaultPrevented)));
  });
  await clickAt(home, TOP);
  await rightClickAt(home, LEFT_HOLE); // takes the hole instead of the top
  await expect(menuItem(home, /tangentes/)).toHaveAttribute("aria-disabled", "true");
  await menuItem(home, /semblables/).click();
  await expect(menu(home)).toBeHidden();
  await expect(properties(home)).toContainText("Éléments3");
  await expect(home.locator("body")).toHaveAttribute("data-browser-menu", "false");

  // On the selection, it keeps everything. Escape only closes the menu.
  await rightClickAt(home, RIGHT_HOLE);
  await expect(menuItem(home, /semblables/)).toContainText("Aucun autre perçage n'a ce diamètre.");
  await home.keyboard.press("Escape");
  await expect(menu(home)).toBeHidden();
  await expect(properties(home)).toContainText("Éléments3");

  // It closes when the view moves, and a drag or the void do not open it.
  await rightClickAt(home, RIGHT_HOLE);
  await expect(menu(home)).toBeVisible();
  const { x, y } = await onScreen(home, TOP);
  await home.mouse.move(x, y);
  await home.mouse.wheel(0, -120);
  await expect(menu(home)).toBeHidden();
  await home.mouse.down({ button: "right" });
  await home.mouse.move(x + 40, y, { steps: 3 });
  await home.mouse.up({ button: "right" });
  await clickInTheVoid(home, "right");
  await home.waitForTimeout(100);
  await expect(menu(home)).toBeHidden();
  await expect(properties(home)).toContainText("Éléments3");

  await importPart(home, parts("fillets.step"));
  await rightClickAt(home, ROUNDED_TOP);
  await home.keyboard.press("End");
  await home.keyboard.press("Enter");
  await expect(properties(home)).toContainText("Éléments17");
});

test("moving the view never changes the selection", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await clickAt(home, LEFT_HOLE);
  const kept = () => expect(properties(home)).toContainText("Diamètre5 mm");
  const { x, y } = await onScreen(home, TOP);
  const drag = async (button: "left" | "middle") => {
    await home.mouse.move(x, y);
    await home.mouse.down({ button });
    await home.mouse.move(x + 60, y + 25, { steps: 4 });
    await home.mouse.up({ button });
  };
  const before = await readCamera(home);
  await drag("left"); // a click that slips
  expect(await readCamera(home)).toEqual(before);
  await kept();
  await home.keyboard.down("Shift");
  await drag("middle");
  await home.keyboard.up("Shift");
  await drag("middle");
  await home.mouse.wheel(0, -600);
  expect(await readCamera(home)).not.toEqual(before);
  await kept();

  // In a navigation mode, the left button does not select. Escape first leaves this mode.
  const orbit = home.getByRole("button", { name: "Tourner" });
  await orbit.click();
  await drag("left");
  await home.mouse.click(x, y);
  await kept();
  await home.keyboard.press("Escape");
  await expect(orbit).toHaveAttribute("aria-pressed", "false");
  await kept();
  await home.keyboard.press("Escape");
  await nothingSelected(home);
});

test("a click on the view cube does not reach the part behind it", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  const box = await viewer(home).boundingBox();
  if (!box) throw new Error("no viewer");
  const cube = { x: box.x + box.width - 64, y: box.y + 64 };
  await home.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 10; i++) await home.mouse.wheel(0, -300); // the part fills the view
  await settled(home);
  await home.mouse.click(cube.x - 120, cube.y + 60);
  await expect(properties(home)).toContainText("Type");
  await home.keyboard.press("Escape");
  await home.mouse.click(cube.x, cube.y);
  await settled(home);
  await nothingSelected(home);
});

test("the selection works while the engine is stopped", async ({ app, home, parts }) => {
  test.setTimeout(40_000);
  await importPart(home, parts("drilled_block.step"));
  await app.stop();
  await expect(home.getByRole("button", { name: "Importer un STEP" })).toHaveAttribute("aria-disabled", "true", { timeout: 10_000 });
  await clickAt(home, LEFT_HOLE);
  await expect(properties(home)).toContainText("Diamètre5 mm");
  await groupRow(home, "5").click();
  await expect(properties(home)).toContainText("Éléments3");
  await app.restart();
});

test("the view stays fluid with 500,000 triangles, and the highlight follows the mouse", async ({ app, page }) => {
  test.setTimeout(60_000);
  app.forgetPreferences();
  await serveBigPart(page);
  await open(app, page);
  await expect(viewer(page)).toHaveAttribute("data-part", "ball", { timeout: 20_000 });
  await settled(page);

  const images = await turnAndCountImages(page);
  const delays = await page.evaluate(async () => {
    const canvas = document.querySelector("[data-testid=viewer] canvas");
    if (!canvas) throw new Error("no canvas");
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const image = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const measured: number[] = [];
    for (let i = 0; i < 60; i++) {
      const start = performance.now();
      const place = { clientX: left + width / 2 + 150 * Math.sin(i), clientY: top + height / 2 + 100 * Math.cos(1.7 * i) };
      canvas.dispatchEvent(new PointerEvent("pointermove", { ...place, bubbles: true, pointerId: 1, pointerType: "mouse" }));
      await image(); // drawn here
      await image(); // and shown before this one
      measured.push(performance.now() - start);
    }
    return measured.sort((a, b) => a - b);
  });
  const [median = 0, slowest = 0] = [delays[30], delays.at(-1)];
  console.log(`500,000 triangles: ${images.toFixed(0)} images/s, highlight in ${median.toFixed(0)} ms, at worst ${slowest.toFixed(0)} ms`);
  expect(images).toBeGreaterThan(30);
  expect(slowest).toBeLessThan(100);
  await page.mouse.click(700, 450);
  await expect(properties(page)).toContainText("TypeAutreAire60 mm²");
});
