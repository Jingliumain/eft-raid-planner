import test from "node:test";
import assert from "node:assert/strict";
import { withFailedRetreat } from "../src/failedRetreat";
import {
  fresh,
  gate,
  here,
  mark,
  uid,
  type Area,
  type Catalog,
} from "../src/model";
import { untarSeason, withSeasonTasks } from "../src/season";

const jaeger = "5c0647fdd443bc2504c2d371";
const base: Catalog = {
  tasks: [],
  maps: [{ id: "rez", slug: "reserve" } as Area],
  items: {},
  traders: { [jaeger]: "Jaeger", "5935c25fb3acc3127c3d8cd9": "Peacekeeper" },
  warnings: [],
  updated: 0,
};
test("Failed Retreat is shared, with three separate Reserve visits and no Woods raid", () => {
  for (const raw of [base, withSeasonTasks({ ...base, season: untarSeason })]) {
    const c = withFailedRetreat(raw);
    const t = c.tasks[0];
    assert.equal(t.name, "The Guiding Hand - Failed Retreat");
    assert.equal(t.trader, jaeger);
    assert.equal(t.location, "rez");
    assert.ok(!t.seasonal);
    assert.equal(t.xp, 28000);
    const p = fresh();
    p.ll[jaeger] = 1;
    assert.equal(gate(t, p, c).state, "locked");
    p.ll[jaeger] = 2;
    assert.equal(gate(t, p, c).state, "check");
    const active = mark(p, t.id, "active");
    assert.deepEqual(here(t, active, "woods"), []);
    const goals = here(t, active, "rez");
    assert.equal(goals.length, 3);
    assert.equal(new Set(goals.map((o) => o.points[0].x)).size, 3);
    assert.ok(goals.every((o) => o.points[0].map === "rez"));
    active.progress[uid(t, goals[1])] = 1;
    assert.deepEqual(here(t, active, "rez"), [goals[0], goals[2]]);
    assert.equal(c.tasks.length, raw.tasks.length + 1);
  }
});
test("prefer the feed by game ID or English name and leave incomplete catalogs alone", () => {
  const c = withFailedRetreat(base);
  assert.equal(withFailedRetreat(c), c);
  const official = { ...c.tasks[0], announced: undefined, xp: 31000 };
  for (const t of [
    { ...official, en: "renamed" },
    { ...official, id: "replacement", en: "The Guiding Hand – Failed Retreat" },
  ]) {
    const raw = { ...base, tasks: [t] };
    assert.equal(withFailedRetreat(raw), raw);
  }
  for (const raw of [
    { ...base, maps: [] },
    { ...base, traders: {} },
  ])
    assert.equal(withFailedRetreat(raw), raw);
});
