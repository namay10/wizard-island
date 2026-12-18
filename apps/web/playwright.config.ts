import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  expect: { timeout: 12000 },
  workers: 1,
  outputDir: "./node_modules/.cache/test-results",
  use: {
    actionTimeout: 9000,
    baseURL: "http://127.0.0.1:5198",
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader"],
    },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node_modules/.bin/vite --host 127.0.0.1 --port 5198 --strictPort",
    url: "http://127.0.0.1:5198",
  },
});
