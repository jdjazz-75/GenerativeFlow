import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type Page, test as base } from "@playwright/test";

const BACKEND = join(import.meta.dirname, "..", "..", "backend");
const PYTHON = join(BACKEND, ".venv", "Scripts", "python.exe");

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
  url = "";
  private process: ChildProcess | null = null;

  async start() {
    this.process = spawn(PYTHON, ["-m", "app"], {
      cwd: BACKEND,
      env: { ...process.env, GENERATIVEFLOW_DATA_DIR: this.dataDir, GENERATIVEFLOW_NO_BROWSER: "1" },
      stdio: "ignore",
    });
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      try {
        const runtime = JSON.parse(readFileSync(join(this.dataDir, "runtime.json"), "utf-8")) as {
          port: number;
          instance_id: string;
        };
        const url = `http://127.0.0.1:${runtime.port}`;
        const health = (await (await fetch(`${url}/api/health`)).json()) as { instance_id: string };
        if (health.instance_id === runtime.instance_id) {
          this.url = url;
          return;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    throw new Error("the application did not start");
  }

  /** Stop the application and its worker at once, as Windows does when the window closes. */
  stop() {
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
    // A port freed meanwhile by another test would be chosen first.
    const blockers = await Promise.all(Array.from({ length: port - FIRST_PORT }, (_, i) => occupy(FIRST_PORT + i)));
    this.stop();
    await this.start();
    for (const blocker of blockers) blocker?.close();
    if (this.url !== previous) throw new Error(`restarted on ${this.url} instead of ${previous}`);
  }

  /** Stop the worker process alone, as a crash of the computation would. */
  killWorker() {
    const killed = execFileSync(PYTHON, ["-c", KILL_WORKER, String(this.process?.pid)], { encoding: "utf-8" });
    if (killed.trim() === "") throw new Error("no worker process");
  }

  dispose() {
    this.stop();
    rmSync(this.dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

const FIRST_PORT = 8421;

/** Hold a port, or return null when it is already taken. */
function occupy(port: number): Promise<Server | null> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(null));
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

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

export const test = base.extend<{ home: Page }, { app: RunningApp }>({
  app: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const app = new RunningApp();
      await app.start();
      await use(app);
      app.dispose();
    },
    { scope: "worker" },
  ],
  /** The interface, opened and ready. */
  home: async ({ app, page }, use) => {
    await page.goto(app.url);
    await page.locator("[data-testid=viewer][data-camera]").waitFor();
    await use(page);
  },
});

export { expect } from "@playwright/test";
