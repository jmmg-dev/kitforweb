import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3100);
const CI = !!process.env.CI;

// Specs that also run on the emulated phone: mobile-only flows, the route smoke test and the
// cross-page flows. The tool blocks stay desktop-only (their layout is the same on both).
const BOTH = /(mobile|routes|preferences)\.spec\.ts/;

export default defineConfig({
  testDir: "./src/tests/e2e",
  fullyParallel: true,
  workers: CI ? 2 : 4,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  // The first visit to each page of `next start` is slow on a loaded machine.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: BOTH },
  ],
  webServer: {
    // The production build, not the dev server. In CI the job builds in an earlier step.
    command: CI ? `npx next start -p ${PORT}` : `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/en`,
    reuseExistingServer: !CI,
    timeout: 300_000,
  },
});
