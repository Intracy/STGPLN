import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = (process.env.E2E_DATA ??= mkdtempSync(join(tmpdir(), "stgpln-e2e-"))), chrome = process.env.CHROME;
export default defineConfig({ testDir: "tests/e2e", timeout: 60000, workers: 1, retries: 0, use: { baseURL: "http://localhost:3199", locale: "de-DE", colorScheme: "light", trace: "retain-on-failure", launchOptions: chrome ? { executablePath: chrome } : {} }, webServer: { command: `node dist/server.mjs > ${join(dir, "log")} 2>&1`, url: "http://localhost:3199/api/gesund", env: { DATA_DIR: dir, PORT: "3199", PUBLIC_URL: "http://localhost:3199" } } });
