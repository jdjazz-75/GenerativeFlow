import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.output",
  timeout: 20_000,
  workers: 3,
  fullyParallel: false,
  reporter: "list",
  projects: [
    { name: "journeys", grepInvert: /@alone/ },
    // Durations are measured last, one by one: the other journeys would take the processor.
    { name: "durations", grep: /@alone/, dependencies: ["journeys"], workers: 1 },
  ],
  use: {
    // Edge comes with Windows: no browser to download.
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    locale: "fr-FR",
    screenshot: "only-on-failure",
  },
});
