import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, "../../backend");
const windowsPython = path.join(backendDir, ".venv", "Scripts", "python.exe");
const posixPython = path.join(backendDir, ".venv", "bin", "python");
const python = existsSync(windowsPython) ? windowsPython : posixPython;

const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog_e2e";

console.log("Preparing isolated E2E database...");
execFileSync(python, [path.resolve(here, "setup_db.py")], {
  cwd: backendDir,
  env: {
    ...process.env,
    E2E_DATABASE_URL: databaseUrl,
  },
  stdio: "inherit",
});
