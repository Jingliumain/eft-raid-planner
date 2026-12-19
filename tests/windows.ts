// Isolated hosted runner only. Install over a synthetic v0.1.0 SQLite database,
// then verify that the installed WebView actually shows the saved profile.
import { DatabaseSync } from "node:sqlite";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { normalize } from "../src/data";
import { files, geometry, story } from "./fixtures";

assert(
  process.platform === "win32" &&
    process.env.GITHUB_ACTIONS === "true" &&
    process.env.TEST_RUNNER === "github-hosted",
);
const temp = mkdtempSync(join(process.env.RUNNER_TEMP!, "raid-"));
const dir = join(process.env.APPDATA!, "app.eftraidplanner.desktop");
mkdirSync(dir, { recursive: true });
const path = join(dir, "planner.db");
assert(!existsSync(path), "Expected a clean Windows runner");
const db = new DatabaseSync(path);
const profile = {
  level: 37,
  faction: "BEAR",
  status: { sample0: "active" },
  completedAt: {},
  progress: {},
  ll: {},
  rep: {},
  keys: [],
  story: true,
  side: true,
  rank: "同時進行",
  map: "",
  chosen: null,
  packed: [],
  setup: true,
  prestige: 0,
};
const saved = JSON.stringify({ version: 1, profiles: { pve: profile } });
db.exec("CREATE TABLE kv(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
const set = db.prepare("INSERT INTO kv(k,v) VALUES (?,?)");
set.run("profiles", saved);
set.run("mode", "pve");
set.run(
  "catalog-v1:pve",
  JSON.stringify(normalize(files, "pve", geometry, story)),
);
set.run(
  geometry[0].maps[0].svgPath,
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
);
db.close();
const destination = join(temp, "installed");
execFileSync(process.argv[2], ["/S", "/D=" + destination], { timeout: 90000 });
const userData = join(temp, "test-webview");
// Choose a free loopback port before starting this isolated WebView2 session.
const server = createServer();
await new Promise<void>((resolve, reject) =>
  server.once("error", reject).listen(0, "127.0.0.1", resolve),
);
const address = server.address();
assert(address && typeof address !== "string");
const port = address.port;
await new Promise<void>((resolve) => server.close(() => resolve()));
const app = spawn(join(destination, "eft-raid-planner.exe"), [], {
  env: {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: userData,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      "--remote-debugging-port=" +
      port +
      " --remote-debugging-address=127.0.0.1",
  },
});
try {
  const endpoint = "http://127.0.0.1:" + port;
  for (let i = 0; i < 120; i++) {
    assert.equal(app.exitCode, null, "App closed during startup");
    const response = await fetch(endpoint + "/json/version", {
      signal: AbortSignal.timeout(1000),
    }).catch(() => null);
    if (response?.ok) break;
    await wait(500);
  }
  const browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? (await context.waitForEvent("page"));
  assert.equal(await page.getByLabel("レベル").inputValue(), "37");
  assert.equal(await page.getByLabel("モード").inputValue(), "pve");
  await page
    .getByRole("checkbox", { name: "Shooting Cans を出撃対象にする" })
    .waitFor();
  const check = new DatabaseSync(path, { readOnly: true });
  assert.equal(
    check.prepare("SELECT v FROM kv WHERE k='profiles'").get()?.v,
    saved,
  );
  check.close();
  await browser.close();
} finally {
  app.kill();
}
