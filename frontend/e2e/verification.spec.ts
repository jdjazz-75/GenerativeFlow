import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";

const status = (page: Page) => page.getByRole("region", { name: "État", exact: true });
const progress = (page: Page) => page.getByRole("progressbar", { name: "Vérification du calcul" });
const about = (page: Page) => page.getByRole("region", { name: "À propos" });
const verify = (page: Page) => about(page).getByRole("button", { name: "Vérifier le calcul" }).click();
const openAbout = (page: Page) => page.getByRole("button", { name: "À propos" }).click();

test.beforeEach(({ app }) => app.forgetVerification());

test("the computation is verified without any project, from any tab, and remembered", async ({ app, start }) => {
  test.setTimeout(90_000);
  await openAbout(start);
  await expect(about(start)).toContainText("pas encore été vérifié sur ce PC");
  await verify(start);
  await expect(progress(start)).toBeVisible();
  await expect(about(start)).toContainText("dans la barre d'état");

  const other = await start.context().newPage();
  await start.close();
  await other.goto(app.url);
  await expect(progress(other)).toBeVisible();
  await openAbout(other);
  await expect(status(other)).toContainText("Terminé", { timeout: 60_000 });
  await expect(about(other)).toContainText("Le calcul est juste");
  await expect(about(other).getByRole("listitem")).toHaveCount(5);
  await expect(about(other)).toContainText(/Attendu 3,36 mm, calculé 3,\d+ mm, toléré 5\s%/);

  await app.restart();
  await other.reload();
  await openAbout(other);
  await expect(about(other)).toContainText("Le calcul est juste");
  await expect(about(other)).toContainText(/Vérifié le \d+/);

  await other.getByRole("button", { name: "Passer en anglais" }).click();
  const english = other.getByRole("region", { name: "About" });
  await expect(english).toContainText("The computation is right");
  await expect(english).toContainText(/Expected 3\.36 mm, computed 3\.\d+ mm, tolerance 5%/);
  expect(await english.innerText()).not.toMatch(/[éèêàçù]|calcul\b|poutre/i);
});

test("a cancelled verification stops in less than 2 s and says nothing", async ({ home }) => {
  await openAbout(home);
  await verify(home);
  await expect(status(home)).toContainText("Résolution", { timeout: 15_000 });
  const asked = Date.now();
  await home.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(status(home)).toContainText("Annulé", { timeout: 2000 });
  expect(Date.now() - asked).toBeLessThan(2000);
  await expect(about(home)).toContainText("pas encore été vérifié");
  await expect(home.getByRole("alert")).toHaveCount(0);
});
