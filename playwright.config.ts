import { defineConfig } from "@playwright/test";

// Playwright must NOT start its own servers during evaluation — the evaluator
// starts the API and UI itself. We only declare the test target and reporter.
export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  fullyParallel: false,          // tests mutate shared data — run serially
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || "./test-results/results.json",
      },
    ],
  ],
  use: {
    baseURL: process.env.UI_BASE_URL || process.env.BASE_URL || "http://127.0.0.1:3000",
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
});