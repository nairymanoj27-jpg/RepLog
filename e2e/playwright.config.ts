import { defineConfig } from "@playwright/test";

const FRONTEND_PORT = 5174;
const BACKEND_PORT = 8001;
const FRONTEND_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog_e2e";

const python =
  process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  use: {
    baseURL: FRONTEND_URL,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  webServer: [
    {
      name: "backend",
      // Reset the isolated *_e2e database before Uvicorn connects to it.
      command: `${python} ../e2e/scripts/setup_db.py && ${python} -m uvicorn app.main:app --host 127.0.0.1 --port ${BACKEND_PORT}`,
      cwd: "../backend",
      url: `${BACKEND_URL}/health`,
      timeout: 90_000,
      reuseExistingServer: false,
      env: {
        ENVIRONMENT: "test",
        DATABASE_URL: E2E_DATABASE_URL,
        ALEMBIC_DATABASE_URL: E2E_DATABASE_URL,
        CORS_ORIGINS: `${FRONTEND_URL},http://localhost:${FRONTEND_PORT}`,
        COOKIE_SECURE: "false",
        COOKIE_SAMESITE: "lax",
      },
    },
    {
      name: "frontend",
      command: `npm run dev -- --host 127.0.0.1 --port ${FRONTEND_PORT} --strictPort`,
      cwd: "../frontend",
      url: FRONTEND_URL,
      timeout: 60_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        VITE_BACKEND_URL: BACKEND_URL,
      },
    },
  ],
});
