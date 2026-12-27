import test from "node:test";
import assert from "node:assert/strict";
import { fresh, gate, mark, type Catalog } from "../src/model";
import { readBackup } from "../src/backup";
import {
  withSeasonTasks,
  seasonProgress,
  oldExitName,
  restrictedExits,
  untarSeason,
} from "../src/season";

const base: Catalog = {
  tasks: [],
  maps: [],
  items: {},
  warnings: [],
  updated: 0,
  traders: { "5935c25fb3acc3127c3d8cd9": "Peacekeeper" },
  season: untarSeason,
};
test("announcement tasks belong only to UNTAR, require confirmation and have no invented goals", () => {
  for (const season of [undefined, "other"]) {
    const c = { ...base, season };
    assert.equal(withSeasonTasks(c), c);
  }
  const c = withSeasonTasks(base);
  assert.equal(base.tasks.length, 0);
  const [peace, drops] = c.tasks;
  assert.equal(gate(peace, fresh(), c).state, "check");
  assert.equal(gate(drops, fresh(), c).state, "locked");
  const done = mark(fresh(), peace.id, "complete");
  assert.equal(gate(drops, done, c).state, "check");
  assert.deepEqual(drops.objectives, []);
  assert.equal(withSeasonTasks(c).tasks.length, 2);
});

test("published task replaces a placeholder and inherits saved status without overwriting a real entry", () => {
  const [peace, drops] = withSeasonTasks(base).tasks;
  const api = {
    ...peace,
    id: "real",
    en: peace.en + " [UNTAR CONTROL]",
    name: "translated",
    announced: undefined,
    xp: 555,
  };
  const c = withSeasonTasks({ ...base, tasks: [api] });
  assert.equal(c.tasks.length, 2);
  assert.equal(c.tasks.find((t) => t.id === "real")?.xp, 555);
  assert.equal(c.tasks.find((t) => t.id === drops.id)?.req[0].task, "real");
  const key = "pvp-season:" + untarSeason;
  const saved = mark(fresh(), peace.id, "complete", 123);
  const p = readBackup(
    JSON.stringify({ version: 1, profiles: { [key]: saved } }),
  ).profiles[key];
  const next = seasonProgress(c, p);
  assert.deepEqual(next.status, { real: "complete" });
  assert.deepEqual(next.completedAt, { real: 123 });
  assert.equal(p.status[peace.id], "complete");
  assert.deepEqual(seasonProgress(c, mark(p, "real", "active")).status, {
    real: "active",
  });
});

test("the former name of a UN checkpoint depends on the map", () => {
  assert.equal(oldExitName("customs", "UN Checkpoint"), "Crossroads");
  assert.equal(oldExitName("shoreline", "UN Checkpoint"), "Road to Customs");
  assert.equal(
    oldExitName("interchange", "UN Checkpoint"),
    "Emercom Checkpoint",
  );
  assert.equal(oldExitName("woods", "UN Checkpoint"), undefined);
  assert.equal(oldExitName("ground-zero", "UN Roadblock South"), undefined);
  assert.equal(restrictedExits("ground-zero-21"), true);
  assert.equal(restrictedExits("factory"), false);
});
