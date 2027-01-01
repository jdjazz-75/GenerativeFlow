import { expect, readCamera, settled, test } from "./fixtures";
import { openStep } from "./parts";

test("shows every zone of the common layout", async ({ home }) => {
  for (const zone of ["Application", "Étapes", "Outils", "Navigateur", "Vue 3D", "Propriétés", "État"]) {
    await expect(home.getByRole("region", { name: zone, exact: true }), zone).toBeVisible();
  }
  await expect(home.getByRole("region", { name: "État", exact: true })).toContainText("Moteur prêt");
});

test("the model and the study are open, and the other steps say what is missing", async ({ home }) => {
  await expect(home.getByRole("button", { name: "Modèle", exact: true })).toHaveAttribute("aria-current", "step");
  await openStep(home, "Étude");
  await openStep(home, "Modèle");
  const missing = { Calcul: "Aucune fixation", Résultat: "forme optimisée", Export: "résultat" };
  for (const [step, reason] of Object.entries(missing)) {
    const button = home.getByRole("button", { name: step, exact: true });
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await button.hover();
    await expect(home.getByRole("tooltip")).toContainText(reason);
    await button.click({ force: true }); // Playwright would wait for it to be enabled
    await expect(button).not.toHaveAttribute("aria-current", "step");
  }
});

for (const width of [1280, 1920]) {
  test(`fits without scrolling at ${width} px`, async ({ home }) => {
    await home.setViewportSize({ width, height: 800 });
    const overflow = await home.evaluate(() => {
      const root = document.documentElement;
      return [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight];
    });
    expect(overflow).toEqual([0, 0]);
  });
}

test("scrolls instead of overlapping below 1280 px", async ({ home }) => {
  await home.setViewportSize({ width: 900, height: 700 });
  const boxes = await Promise.all(
    ["Navigateur", "Vue 3D", "Propriétés"].map((name) =>
      home.getByRole("region", { name, exact: true }).boundingBox(),
    ),
  );
  const [left, view, right] = boxes.map((box) => box ?? { x: 0, width: 0 });
  if (!left || !view || !right) throw new Error("missing zone");
  expect(left.x + left.width).toBeLessThanOrEqual(view.x + 1);
  expect(view.x + view.width).toBeLessThanOrEqual(right.x + 1);
  expect(right.x + right.width).toBeGreaterThan(900);
  await home.mouse.move(100, 20);
  await home.mouse.wheel(600, 0);
  await expect.poll(() => home.evaluate(() => window.scrollX)).toBeGreaterThan(300);
});

test("explains the problem when 3D is not available", async ({ app, home }) => {
  await home.addInitScript(`
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith("webgl") ? null : original.call(this, type, ...rest);
    };
  `);
  await home.goto(app.url);
  await expect(home.getByRole("region", { name: "Vue 3D" })).toContainText("accélération matérielle");
  await expect(home.getByRole("region", { name: "État", exact: true })).toContainText("Moteur prêt");
});

test("shows its splash screen for five seconds, only when the application starts", async ({ app, home }) => {
  const splash = home.getByRole("img", { name: "GenerativeFlow" });
  await home.goto("about:blank");
  await home.goto(`${app.url}/#start`); // the address opened by start.bat
  await expect(splash).toBeVisible();
  const start = Date.now();
  expect(home.url()).toBe(`${app.url}/`);
  await expect(splash).toBeHidden({ timeout: 8000 });
  expect(Date.now() - start).toBeGreaterThan(4500);
  expect(Date.now() - start).toBeLessThan(6500);

  await home.reload();
  await home.locator("[data-testid=viewer][data-camera]").waitFor();
  await expect(splash).toHaveCount(0);
});

test("a click closes the splash screen without touching what is behind", async ({ app, home }) => {
  await home.goto("about:blank");
  await home.goto(`${app.url}/#start`);
  const splash = home.getByRole("img", { name: "GenerativeFlow" });
  await expect(splash).toBeVisible();
  await home.locator("[data-testid=viewer][data-part]").waitFor();
  await settled(home);
  const before = await readCamera(home);
  await splash.click();
  await expect(splash).toHaveCount(0, { timeout: 1000 });
  expect(await readCamera(home)).toEqual(before);
  await home.getByRole("button", { name: "À propos" }).click();
  await expect(home.getByRole("region", { name: "À propos" }).getByRole("img", { name: "GenerativeFlow" })).toBeVisible();
});

test("a lost 3D view is explained, then drawn again by itself", async ({ home }) => {
  const view = home.getByTestId("viewer");
  const message = home.getByRole("region", { name: "Vue 3D" }).getByRole("alert");
  await home.evaluate(() => {
    const context = document.querySelector<HTMLCanvasElement>(".viewer canvas")?.getContext("webgl2");
    const loss = context?.getExtension("WEBGL_lose_context");
    Object.assign(window, { loss });
    loss?.loseContext(); // what a restart of the graphics driver does
  });
  await expect(message).toContainText("carte graphique");
  const empty = (await view.screenshot()).length;
  await home.evaluate(() => (window as unknown as { loss: WEBGL_lose_context }).loss.restoreContext());
  await expect(message).toHaveCount(0);
  // Without any action of the user, the picture is rich again.
  await expect.poll(async () => (await view.screenshot()).length).toBeGreaterThan(empty * 4);
});

test("never contacts another address", async ({ app, home }) => {
  const foreign: string[] = [];
  home.on("request", (request) => {
    if (!request.url().startsWith(app.url) && !/^(data|blob):/.test(request.url())) foreign.push(request.url());
  });
  await home.goto(app.url);
  await home.locator("[data-testid=viewer][data-camera]").waitFor();
  await home.waitForTimeout(1000);
  expect(foreign).toEqual([]);
});
