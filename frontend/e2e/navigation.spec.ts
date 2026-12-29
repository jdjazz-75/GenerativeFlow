import type { Page } from "@playwright/test";

import { expect, readCamera, test } from "./fixtures";

async function viewerCenter(page: Page) {
  const box = await page.getByTestId("viewer").boundingBox();
  if (!box) throw new Error("no viewer");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, right: box.x + box.width, top: box.y };
}

async function dragMiddle(page: Page, dx: number, dy: number) {
  const { x, y } = await viewerCenter(page);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up({ button: "middle" });
}

const settled = (page: Page) => page.waitForTimeout(450);

test("the wheel zooms towards the cursor", async ({ home }) => {
  const before = await readCamera(home);
  const { x, y } = await viewerCenter(home);
  await home.mouse.move(x + 200, y + 100);
  await home.mouse.wheel(0, -400);
  await expect.poll(async () => (await readCamera(home)).distance).toBeLessThan(before.distance * 0.9);
  const after = await readCamera(home);
  expect(after.target).not.toEqual(before.target); // the centre moved towards the cursor
  expect(after.azimuth).toBeCloseTo(before.azimuth, 3);
});

test("the middle button pans", async ({ home }) => {
  const before = await readCamera(home);
  await dragMiddle(home, 120, 60);
  const after = await readCamera(home);
  expect(after.target).not.toEqual(before.target);
  expect(after.azimuth).toBeCloseTo(before.azimuth, 3);
  expect(after.polar).toBeCloseTo(before.polar, 3);
});

test("Shift and the middle button orbit", async ({ home }) => {
  const before = await readCamera(home);
  await home.keyboard.down("Shift");
  await dragMiddle(home, 120, 40);
  await home.keyboard.up("Shift");
  const after = await readCamera(home);
  expect(Math.abs(after.azimuth - before.azimuth)).toBeGreaterThan(0.2);
  expect(after.target).toEqual(before.target);
});

for (const [name, fit] of Object.entries({
  "F6": async (page: Page) => page.keyboard.press("F6"),
  "a double click of the middle button": async (page: Page) => {
    const { x, y } = await viewerCenter(page);
    await page.mouse.move(x, y);
    for (let i = 0; i < 2; i++) await page.mouse.click(x, y, { button: "middle" });
  },
  "the navigation bar": async (page: Page) =>
    page.getByRole("toolbar", { name: "Navigation" }).getByRole("button", { name: "Cadrer tout" }).click(),
})) {
  test(`${name} frames everything and keeps the orientation`, async ({ home }) => {
    const start = await readCamera(home);
    const { x, y } = await viewerCenter(home);
    await home.mouse.move(x + 150, y);
    await home.mouse.wheel(0, -600);
    await home.keyboard.down("Shift");
    await dragMiddle(home, 90, 0);
    await home.keyboard.up("Shift");
    const turned = await readCamera(home);
    await fit(home);
    await settled(home);
    const framed = await readCamera(home);
    expect(framed.distance).toBeCloseTo(start.distance, 0);
    expect(framed.target.map(Math.round)).toEqual(start.target.map(Math.round));
    expect(framed.azimuth).toBeCloseTo(turned.azimuth, 2);
  });
}

test("the view cube gives faces and corners", async ({ home }) => {
  const { right, top } = await viewerCenter(home);
  const cube = { x: right - 64, y: top + 64 };
  await home.mouse.click(cube.x, cube.y - 20); // top face, seen from the starting corner
  await settled(home);
  expect((await readCamera(home)).polar).toBeCloseTo(0, 1);
  await home.mouse.click(cube.x, cube.y + 30); // lower edge of the top face: between top and front
  await settled(home);
  const edge = await readCamera(home);
  expect(edge.polar).toBeCloseTo(Math.PI / 4, 1);
  expect(edge.azimuth).toBeCloseTo(-Math.PI / 2, 1);
  await home.getByRole("button", { name: "Vue de départ" }).first().click();
  await settled(home);
  expect((await readCamera(home)).azimuth).toBeCloseTo(-Math.PI / 4, 1);
});

/** From the centre of the view cube to the middle of an edge: the distance the mouse moves for one radian. */
const CUBE_RADIUS = 43.7;

async function dragCube(page: Page, dx: number, dy: number) {
  const { right, top } = await viewerCenter(page);
  await page.mouse.move(right - 64, top + 64);
  await page.mouse.down();
  await page.mouse.move(right - 64 + dx, top + 64 + dy, { steps: 8 });
  const held = await readCamera(page);
  await page.mouse.up();
  return held;
}

test("dragging the view cube turns the view with the mouse", async ({ home }) => {
  const before = await readCamera(home);
  const held = await dragCube(home, -90, -20); // ends outside the cube
  expect(held.azimuth).toBeCloseTo(before.azimuth + 90 / CUBE_RADIUS, 2);
  expect(held.polar).toBeCloseTo(before.polar + 20 / CUBE_RADIUS, 2);
  expect(held.distance).toBeCloseTo(before.distance, 3);
  expect(held.target).toEqual(before.target);
  await settled(home);
  expect(await readCamera(home)).toEqual(held); // the release does not choose a face
});

test("a drag that ends on the view cube does not choose a face", async ({ home }) => {
  const held = await dragCube(home, 12, 8);
  await settled(home);
  expect(await readCamera(home)).toEqual(held);
});

test("dragging the view cube stops at the top view", async ({ home }) => {
  const { polar } = await dragCube(home, 0, 300);
  expect(polar).toBeCloseTo(0, 2);
});

test("a click on the view cube accepts a trembling hand", async ({ home }) => {
  const { right, top } = await viewerCenter(home);
  await home.mouse.move(right - 64, top + 44);
  await home.mouse.down();
  await home.mouse.move(right - 62, top + 45);
  await home.mouse.up();
  await settled(home);
  expect((await readCamera(home)).polar).toBeCloseTo(0, 1);
});

test("the view cube turns the view only once when the left button already orbits", async ({ home }) => {
  await home.getByRole("button", { name: "Tourner" }).click();
  const before = await readCamera(home);
  const held = await dragCube(home, 40, 0);
  expect(held.azimuth).toBeCloseTo(before.azimuth - 40 / CUBE_RADIUS, 2);
  // Elsewhere, the left button orbits as before.
  const { x, y } = await viewerCenter(home);
  await home.mouse.move(x, y);
  await home.mouse.down();
  await home.mouse.move(x + 100, y, { steps: 5 });
  await home.mouse.up();
  expect(Math.abs((await readCamera(home)).azimuth - held.azimuth)).toBeGreaterThan(0.2);
});

test("the navigation bar gives its action to the left button", async ({ home }) => {
  const orbit = home.getByRole("button", { name: "Tourner" });
  await orbit.click();
  await expect(orbit).toHaveAttribute("aria-pressed", "true");
  const before = await readCamera(home);
  const { x, y } = await viewerCenter(home);
  await home.mouse.move(x, y);
  await home.mouse.down();
  await home.mouse.move(x + 100, y, { steps: 5 });
  await home.mouse.up();
  expect(Math.abs((await readCamera(home)).azimuth - before.azimuth)).toBeGreaterThan(0.2);
  await home.keyboard.press("Escape");
  await expect(orbit).toHaveAttribute("aria-pressed", "false");
});
