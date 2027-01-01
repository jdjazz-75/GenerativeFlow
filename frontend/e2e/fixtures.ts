import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { expect, type Locator, type Page, test as base } from "@playwright/test";

import type { Job, ModelState, OpenProject } from "../src/lib/api/client";

export const BACKEND = join(import.meta.dirname, "..", "..", "backend");
export const PYTHON = join(BACKEND, ".venv", "Scripts", "python.exe");

/** Compiling the engine takes half a minute, at full power: done once for all the tests, those of Python included. */
const COMPILED = join(BACKEND, ".pytest_cache", "numba");

const KILL_WORKER = `
import psutil, sys
for process in psutil.Process(int(sys.argv[1])).children(recursive=True):
    if "spawn_main" in " ".join(process.cmdline()):
        process.kill()
        print(process.pid)
`;

/** The real application, built interface included, with its own data folder. */
export class RunningApp {
  readonly dataDir = mkdtempSync(join(tmpdir(), "generativeflow-e2e-"));
  readonly projectsDir = join(this.dataDir, "projects");
  private readonly outputFile = join(this.dataDir, "output.txt");
  url = "";
  private process: ChildProcess | null = null;
  private turn: Server | null = null;

  /** The part is the one of the project opened for the journeys that need any. */
  constructor(private readonly part: string) {}

  async start() {
    this.turn ??= await waitForTurn();
    await this.launch();
    this.endTurn();
  }

  private async launch() {
    const output = openSync(this.outputFile, "w");
    this.process = spawn(PYTHON, ["-m", "app"], {
      cwd: BACKEND,
      env: {
        ...process.env,
        GENERATIVEFLOW_DATA_DIR: this.dataDir,
        GENERATIVEFLOW_NO_BROWSER: "1",
        NUMBA_CACHE_DIR: COMPILED,
      },
      stdio: ["ignore", output, output],
    });
    closeSync(output);
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      try {
        const runtime = JSON.parse(readFileSync(join(this.dataDir, "runtime.json"), "utf-8")) as {
          port: number;
          instance_id: string;
        };
        const url = `http://127.0.0.1:${runtime.port}`;
        // Another program may hold the previous address, and never answer.
        const answer = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(500) });
        const health = (await answer.json()) as { instance_id: string };
        if (health.instance_id === runtime.instance_id) {
          this.url = url;
          return;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    throw new Error(`the application did not start\n${this.lastWords()}`);
  }

  /** What the application said before it failed: its window, then the end of its log. */
  private lastWords(): string {
    const files = [this.outputFile, join(this.dataDir, "logs", "app.log")].filter((file) => existsSync(file));
    const texts = files.map((file) => readFileSync(file, "utf-8").trimEnd().split("\n").slice(-30).join("\n"));
    return [`exit code: ${this.process?.exitCode ?? "still running"}`, ...texts].join("\n---\n");
  }

  /**
   * Stop the application and its worker at once, as Windows does when the window closes. Until it
   * starts again, no other test starts or closes its own: the addresses would change hands.
   */
  async stop() {
    this.turn ??= await waitForTurn();
    this.kill();
  }

  private endTurn() {
    this.turn?.close();
    this.turn = null;
  }

  private kill() {
    if (this.process?.pid === undefined) return;
    try {
      execFileSync("taskkill", ["/PID", String(this.process.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // Already stopped.
    }
    this.process = null;
  }

  /** Start again at the same address, as the usual port allows when nothing else changed. */
  async restart() {
    const previous = this.url;
    const port = Number(new URL(previous).port);
    await this.stop();
    // The first free port is chosen: leave only the previous one.
    const blockers = await Promise.all(Array.from({ length: port - FIRST_PORT }, (_, i) => occupy(FIRST_PORT + i)));
    await this.start();
    for (const blocker of blockers) blocker?.close();
    if (this.url !== previous) throw new Error(`restarted on ${this.url} instead of ${previous}`);
  }

  /** Close the application, then start it while another program holds its address. */
  async restartElsewhere() {
    const port = Number(new URL(this.url).port);
    await this.stop();
    const blocker = await occupy(port);
    await this.start();
    blocker?.close();
    if (Number(new URL(this.url).port) === port) throw new Error("the address did not change");
  }

  /** As before the first launch. */
  forgetPreferences() {
    rmSync(join(this.dataDir, "preferences.json"), { force: true });
  }

  /** Back to the materials the application comes with. */
  forgetMaterials() {
    for (const name of ["materials.json", "materials.damaged.json"]) rmSync(join(this.dataDir, name), { force: true });
  }

  /** As if the computation had never been verified on this PC. */
  forgetVerification() {
    rmSync(join(this.dataDir, "verification.json"), { force: true });
  }

  async call<T>(method: string, path: string, body?: BodyInit): Promise<T> {
    const answer = await fetch(`${this.url}/api/${path}`, { method, body });
    if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${await answer.text()}`);
    return (answer.status === 204 ? undefined : await answer.json()) as T;
  }

  /** Import a file without the interface, and wait for its project. */
  async createProject(path: string, name = basename(path)) {
    let job = await this.call<Job>("POST", `model/import?file_name=${encodeURIComponent(name)}`, readFileSync(path));
    while (isActive(job)) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      job = await this.call<Job>("GET", `jobs/${job.id}`);
    }
    if (job.status !== "succeeded") throw new Error(`${name}: ${job.status}`);
  }

  async ensureProject() {
    if ((await this.call<OpenProject | null>("GET", "project")) === null) await this.createProject(this.part);
  }

  /** As before the first import: no project at all, open or not. */
  async forgetProjects() {
    const { choice } = await this.call<ModelState>("GET", "model");
    if (choice) await this.call("DELETE", "model/choice");
    await this.call("DELETE", "project");
    const usual = new Blob(['{"folder": null}'], { type: "application/json" });
    await this.call("PUT", "projects/location", usual);
    rmSync(this.projectsDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }

  /** Stop the worker process alone, as a crash of the computation would. */
  killWorker() {
    const killed = execFileSync(PYTHON, ["-c", KILL_WORKER, String(this.process?.pid)], { encoding: "utf-8" });
    if (killed.trim() === "") throw new Error("no worker process");
  }

  async dispose() {
    await this.stop();
    this.endTurn();
    rmSync(this.dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

const FIRST_PORT = 8421;
/** Held by the test whose application is starting, stopped or closing. Windows frees it if the test crashes. */
const TURN_PORT = 8420;

async function waitForTurn(): Promise<Server> {
  for (;;) {
    const turn = await occupy(TURN_PORT);
    if (turn) return turn;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Hold a port, or return null when it is already taken. */
function occupy(port: number): Promise<Server | null> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(null));
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

const isActive = (job: Job) => ["queued", "running", "cancelling"].includes(job.status);

export interface Camera {
  azimuth: number;
  polar: number;
  distance: number;
  target: [number, number, number];
}

export async function readCamera(page: Page): Promise<Camera> {
  const value = await page.getByTestId("viewer").getAttribute("data-camera");
  return JSON.parse(value ?? "null") as Camera;
}

/**
 * Images per second in which an attribute changes, while the mouse is moved for two seconds.
 * `place` says where the mouse is at each step.
 */
export async function countImages(
  page: Page,
  { of, attribute }: { of: Locator; attribute: string },
  place: (step: number) => { x: number; y: number },
): Promise<number> {
  await of.evaluate((element, name) => {
    const images: number[] = [];
    // One count per drawn image, however many times it changed in between.
    new MutationObserver(() => {
      requestAnimationFrame((time) => {
        if (images.at(-1) !== time) images.push(time);
      });
    }).observe(element, { attributes: true, attributeFilter: [name] });
    Object.assign(window, { images });
  }, attribute);
  const start = Date.now();
  for (let i = 0; Date.now() - start < 2000; i++) {
    const { x, y } = place(i);
    await page.mouse.move(x, y);
  }
  const seconds = (Date.now() - start) / 1000;
  const count = await page.evaluate(() => (window as unknown as { images: number[] }).images.length);
  return count / seconds;
}

/** Images of the 3D view drawn per second while it is turned with the mouse. */
export async function turnAndCountImages(page: Page): Promise<number> {
  const viewer = page.getByTestId("viewer");
  const box = await viewer.boundingBox();
  if (!box) throw new Error("no viewer");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.keyboard.down("Shift");
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "middle" });
  const images = await countImages(page, { of: viewer, attribute: "data-camera" }, (step) => ({
    x: x + 150 * Math.sin(step / 25),
    y: y + 40 * Math.sin(step / 40),
  }));
  await page.mouse.up({ button: "middle" });
  await page.keyboard.up("Shift");
  return images;
}

/** Wait until the camera stops moving. */
export async function settled(page: Page) {
  let last = "";
  await expect
    .poll(
      async () => {
        const [before, now] = [last, JSON.stringify(await readCamera(page))];
        last = now;
        return before === now;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

/** Show the workspace and its part. A project is opened first, if there is none. */
export async function open(app: RunningApp, page: Page) {
  await app.ensureProject();
  await page.goto(app.url);
  await page.locator("[data-testid=viewer][data-part][data-camera]").waitFor();
  await settled(page);
}

interface Shared {
  app: RunningApp;
  /** Path of a STEP file of the engine tests, written once per worker. */
  parts: (name: string) => string;
}

export const test = base.extend<{ home: Page; start: Page }, Shared>({
  parts: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const folder = mkdtempSync(join(tmpdir(), "generativeflow-parts-"));
      execFileSync(PYTHON, [join(BACKEND, "tests", "fixtures", "make_parts.py"), folder], { stdio: "ignore" });
      await use((name) => join(folder, name));
      rmSync(folder, { recursive: true, force: true });
    },
    { scope: "worker", timeout: 60_000 },
  ],
  app: [
    async ({ parts }, use) => {
      const app = new RunningApp(parts("bracket.step"));
      await app.start();
      await use(app);
      await app.dispose();
    },
    { scope: "worker" },
  ],
  /** The interface, opened on a project, with the usual preferences. */
  home: async ({ app, page }, use) => {
    app.forgetPreferences();
    await open(app, page);
    await use(page);
  },
  /** The home screen of an application just installed: no project, usual preferences and materials. */
  start: async ({ app, page }, use) => {
    app.forgetPreferences();
    app.forgetMaterials();
    await app.forgetProjects();
    await page.goto(app.url);
    await expect(page.getByRole("region", { name: "Accueil" })).toBeVisible();
    await use(page);
  },
});

export { expect };
