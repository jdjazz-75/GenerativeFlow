import type { Page } from "@playwright/test";

import { expect, readCamera, type RunningApp, test } from "./fixtures";

const status = (page: Page) => page.getByRole("region", { name: "État", exact: true });
const progress = (page: Page) => page.getByRole("progressbar", { name: "Test du moteur" });
const testButton = (page: Page) => page.getByRole("button", { name: "Tester le moteur" });

const percent = async (page: Page) => Number(await progress(page).getAttribute("aria-valuenow"));

async function open(app: RunningApp, page: Page) {
  await page.goto(app.url);
  await page.locator("[data-testid=viewer][data-camera]").waitFor();
}

async function startTest(page: Page) {
  await page.getByRole("button", { name: "À propos" }).click();
  await testButton(page).click();
  await expect(progress(page)).toBeVisible();
}

/** Images of the 3D view drawn per second while it is turned with the mouse. */
async function turnAndCountImages(page: Page): Promise<number> {
  const box = await page.getByTestId("viewer").boundingBox();
  if (!box) throw new Error("no viewer");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(() => {
    const viewer = document.querySelector("[data-testid=viewer]");
    if (!viewer) throw new Error("no viewer");
    const images: number[] = [];
    // One count per drawn image, however many times the camera changed in between.
    new MutationObserver(() => {
      requestAnimationFrame((time) => {
        if (images.at(-1) !== time) images.push(time);
      });
    }).observe(viewer, { attributes: true, attributeFilter: ["data-camera"] });
    Object.assign(window, { images });
  });
  await page.keyboard.down("Shift");
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "middle" });
  const start = Date.now();
  for (let i = 0; Date.now() - start < 2000; i++) {
    await page.mouse.move(x + 150 * Math.sin(i / 25), y + 40 * Math.sin(i / 40));
  }
  const seconds = (Date.now() - start) / 1000;
  await page.mouse.up({ button: "middle" });
  await page.keyboard.up("Shift");
  const count = await page.evaluate(() => (window as unknown as { images: number[] }).images.length);
  return count / seconds;
}

test("a test of the engine is followed to its end, from any tab, in a fluid interface", async ({ app, home }) => {
  await startTest(home);
  const other = await home.context().newPage();
  await open(app, other);
  await expect(progress(other)).toBeVisible();
  await home.bringToFront();

  const images = await turnAndCountImages(home);
  console.log(`3D view: ${images.toFixed(0)} images per second during the job`);
  expect(images).toBeGreaterThan(30);

  const before = await percent(home);
  await home.reload();
  await expect(progress(home)).toBeVisible();
  expect(await percent(home)).toBeGreaterThanOrEqual(before);

  for (const page of [home, other]) await expect(status(page)).toContainText("Terminé", { timeout: 12_000 });
  await expect(progress(home)).toBeHidden();
  await other.close();
});

test("cancelling stops the job in less than 2 s, without any error", async ({ home }) => {
  await startTest(home);
  await home.mouse.move(10, 10); // a tooltip closed by a click comes back with the mouse
  await testButton(home).hover();
  await expect(home.getByRole("tooltip")).toContainText("déjà en cours");
  const start = Date.now();
  await home.getByRole("button", { name: "Annuler" }).click();
  await expect(status(home)).toContainText("Annulé", { timeout: 2000 });
  expect(Date.now() - start).toBeLessThan(2000);
  await expect(home.getByRole("alert")).toHaveCount(0);
  await home.getByRole("button", { name: "Fermer" }).last().click();
  await expect(status(home)).not.toContainText("Annulé");
});

test("a killed computation is explained in less than 3 s, and can be started again", async ({ app, home }) => {
  await startTest(home);
  app.killWorker();
  await expect(home.getByRole("alert")).toContainText("Le calcul s'est arrêté brutalement", { timeout: 3000 });
  await expect(status(home)).toContainText("Moteur prêt");
  await testButton(home).click();
  await expect(status(home)).toContainText("Compte à rebours");
  await expect.poll(() => percent(home)).toBeGreaterThan(2);
  await home.getByRole("button", { name: "Annuler" }).click();
  await expect(status(home)).toContainText("Annulé");
});

test("an engine that stops is announced, then found again without reloading the page", async ({ app, home }) => {
  await startTest(home);
  await home.evaluate(() => Object.assign(window, { sameDocument: true }));
  app.stop();

  const banner = home.getByRole("alert").filter({ hasText: "Le moteur ne répond plus" });
  await expect(banner).toBeVisible({ timeout: 5000 });
  await expect(banner).toContainText("start.bat");
  await expect(status(home)).toContainText("Moteur arrêté");
  await expect(status(home)).toContainText("Suivi interrompu");

  // The view and the panels still work; only what needs the engine is blocked, with its reason.
  const before = await readCamera(home);
  await home.getByRole("toolbar", { name: "Navigation" }).getByRole("button", { name: "Cadrer tout" }).hover();
  const box = await home.getByTestId("viewer").boundingBox();
  if (!box) throw new Error("no viewer");
  await home.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await home.mouse.wheel(0, -400);
  await expect.poll(async () => (await readCamera(home)).distance).toBeLessThan(before.distance);
  for (const name of ["Tester le moteur", "Ouvrir le dossier du journal", "Annuler"]) {
    const button = home.getByRole("button", { name });
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await button.hover();
    await expect(home.getByRole("tooltip")).toContainText("start.bat");
  }

  await app.restart();
  await expect(banner).toBeHidden({ timeout: 5000 });
  await expect(status(home)).toContainText("Moteur prêt");
  await expect(home.getByRole("alert")).toContainText("a été perdu");
  await expect(testButton(home)).toHaveAttribute("aria-disabled", "false");
  expect(await home.evaluate(() => "sameDocument" in window)).toBe(true);
});

test("the engine still obeys when the PC loses its network", async ({ home }) => {
  await home.evaluate(() => window.dispatchEvent(new Event("offline")));
  await startTest(home);
  await home.getByRole("button", { name: "Annuler" }).click();
  await expect(status(home)).toContainText("Annulé");
});

test("the about page describes the PC and opens the log folder", async ({ home }) => {
  let opened = 0;
  await home.route("**/api/system/open-logs", async (route) => {
    opened += 1; // the real call would open a window on this PC
    await route.fulfill({ status: 204 });
  });
  await home.getByRole("button", { name: "À propos" }).click();
  const about = home.getByRole("region", { name: "À propos" });
  await expect(about).toContainText("0.1.0");
  await expect(about).toContainText(/Mémoire\s*\d+(,\d)? Go/);
  await expect(about).toContainText(/\d+ utilisés pour le calcul, sur \d+/);
  await about.getByRole("button", { name: "Ouvrir le dossier du journal" }).click();
  await expect.poll(() => opened).toBe(1);
  await expect(about.getByRole("alert")).toHaveCount(0);
  await about.getByRole("button", { name: "Fermer" }).click();
  await expect(home.getByRole("region", { name: "Propriétés" })).toBeVisible();
});
