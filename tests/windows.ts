// Isolated hosted runner only. Install over a synthetic v0.1.0 SQLite database,
// then verify that the installed WebView actually shows the saved profile.
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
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
// Only the saved PvE level can access this map. Only the active task gets
// a raid checkbox, so a default profile cannot satisfy the UI assertion.
const catalog = normalize(files, "pve", geometry, story);
catalog.maps[0].min = catalog.maps[0].max = profile.level;
set.run("catalog-v1:pve", JSON.stringify(catalog));
set.run(
  geometry[0].maps[0].svgPath,
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>',
);
db.close();
const destination = join(temp, "installed");
execFileSync(process.argv[2], ["/S", "/D=" + destination], { timeout: 90000 });
execFileSync(
  "powershell.exe",
  [
    "-NoProfile",
    "-NonInteractive",
    "-File",
    "tests/desktop.ps1",
    join(destination, "eft-raid-planner.exe"),
  ],
  { timeout: 90000, stdio: "inherit" },
);
const check = new DatabaseSync(path, { readOnly: true });
assert.equal(
  check.prepare("SELECT v FROM kv WHERE k='profiles'").get()?.v,
  saved,
);
check.close();
