import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  ancestors,
  mark,
  gate,
  pack,
  plans,
  settle,
  uid,
  visibleGoals,
  type Task,
  type Objective,
  type Catalog,
  type Area,
} from "../src/model";
import { readBackup } from "../src/data";
const goal = (id: string, props: Partial<Objective> = {}): Objective => ({
  id,
  type: "visit",
  text: id,
  en: id,
  count: 1,
  optional: false,
  maps: ["a"],
  points: [],
  keys: [],
  items: [],
  weapons: [],
  wear: [],
  mods: [],
  avoid: [],
  hours: [],
  fir: false,
  ...props,
});
const task = (id: string, props: Partial<Task> = {}): Task => ({
  id,
  name: id,
  en: id,
  min: 1,
  trader: "t",
  story: false,
  xp: 200,
  wiki: "",
  kappa: false,
  faction: "Any",
  req: [],
  traderReq: [],
  unknown: [],
  delay: 0,
  prestige: 0,
  excludes: [],
  keys: [],
  objectives: [goal(id)],
  ...props,
});
const catalog = (...tasks: Task[]): Catalog => ({
  tasks,
  items: {},
  traders: { t: "Trader" },
  maps: ["a", "b"].map((id) => ({ id, name: id, min: 0, max: 100 }) as Area),
  updated: 1,
  warnings: [],
});
test("level, faction, trader and manual correction", () => {
  const t = task("test", {
    min: 3,
    faction: "BEAR",
    traderReq: [
      { trader: "t", value: 2, requirementType: "level", compareMethod: ">=" },
    ],
  });
  const p = fresh(),
    c = catalog(t);
  assert.equal(gate(t, p, c).state, "locked");
  p.level = 3;
  p.faction = "BEAR";
  assert.equal(gate(t, p, c).state, "check");
  p.ll.t = 1;
  assert.equal(gate(t, p, c).state, "locked");
  p.ll.t = 2;
  assert.equal(gate(t, p, c).state, "available");
  p.level = 1;
  assert.equal(gate(t, mark(p, "test", "active"), c).state, "active");
});
test("failed branch, delay and ambiguous prerequisites", () => {
  const a = task("a"),
    b = task("b", {
      req: [{ task: "a", status: ["complete", "failed"] }],
      delay: 30,
    }),
    c = catalog(a, b);
  const p = mark(fresh(), "a", "complete", 100);
  assert.equal(gate(b, p, c, 200).state, "check");
  assert.equal(gate(b, p, c, 30200).state, "available");
  assert.equal(ancestors(c.tasks, fresh(), ["b"]).length, 0);
  assert.equal(
    gate({ ...b, delay: 0 }, mark(p, "a", "failed"), c).state,
    "available",
  );
});
test("ancestors skip branches and prevent cycles", () => {
  const tasks = [
    task("a", { req: [{ task: "b", status: ["complete"] }] }),
    task("b", {
      req: [
        { task: "a", status: ["complete"] },
        { task: "c", status: ["active"] },
      ],
    }),
    task("c"),
  ];
  assert.deepEqual(ancestors(tasks, fresh(), ["a"]), ["b"]);
});
test("only this map, current story step, toggles and incomplete goals", () => {
  const a = task("a", { objectives: [goal("1"), goal("2", { maps: ["b"] })] }),
    b = task("b", { story: true, objectives: [goal("3"), goal("4")] });
  const c = catalog(a, b),
    p = mark(mark(fresh(), "a", "active"), "b", "active");
  assert.equal(visibleGoals(b, p).length, 1);
  assert.equal(plans(c, p)[0].count, 2);
  p.story = false;
  p.progress[uid(a, a.objectives[0])] = 1;
  assert.equal(plans(c, p)[0].map.id, "b");
  p.side = false;
  assert.equal(plans(c, p)[0].count, 0);
});
test("unique keys, consumed item totals, conflicts, owned keys only", () => {
  const a = goal("a", {
      type: "mark",
      keys: [["key"]],
      items: ["marker"],
      weapons: ["m"],
      hours: [22, 23],
      wear: [["vest"]],
    }),
    b = goal("b", {
      ...a,
      id: "b",
      count: 3,
      hours: [5],
      weapons: ["r"],
      wear: [],
      avoid: ["vest"],
    });
  const t = task("a", { objectives: [a, b] }),
    p = mark(fresh(), "a", "active");
  p.progress[uid(t, b)] = 1;
  const result = pack([{ task: t, goals: [a, b] }], p, "a");
  assert.equal(result.goods.find((g) => g[1].kind === "鍵")?.[1].n, 1);
  assert.equal(result.goods.find((g) => g[1].kind === "持込")?.[1].n, 3);
  assert.equal(result.conflicts.length, 3);
  p.rank = "所持鍵のみ";
  assert.equal(plans(catalog(t), p)[0].count, 0);
  p.keys.push("key");
  assert.equal(plans(catalog(t), p)[0].count, 1);
});
test("raid results do not count lost quest items or automatically turn in tasks", () => {
  const goals = [
      goal("q", { type: "findQuestItem" }),
      goal("e", { type: "extract" }),
      goal("s", { type: "shoot", count: 3 }),
    ],
    t = task("a", { objectives: goals }),
    p = mark(fresh(), "a", "active");
  for (const r of ["死亡", "ランスルー", "生還"] as const) {
    const next = settle(
      p,
      [{ task: t, goals }],
      { "a/q": 1, "a/e": 1, "a/s": 9 },
      r,
    );
    assert.equal(next.progress["a/s"], 3);
    assert.equal(next.progress["a/q"], r === "生還" ? 1 : undefined);
    assert.equal(next.progress["a/e"], r === "生還" ? 1 : undefined);
    assert.equal(next.status.a, "active");
  }
});
test("save roundtrip and invalid files", () => {
  const a = {
    version: 1,
    profiles: {
      regular: fresh(),
      "pvp-season:123": mark(fresh(), "story-tour", "active"),
    },
  };
  assert.deepEqual(readBackup(JSON.stringify(a)), a);
  assert.throws(() =>
    readBackup('{"version":1,"profiles":{"pve":{"level":-3}}}'),
  );
  assert.throws(() => readBackup("{}"));
});

test("unreported level and requirements must not create a confident unlock", () => {
  const t = task("no-gates", { min: 0 });
  assert.equal(gate(t, fresh(), catalog(t)).state, "check");
  assert.equal(
    gate(t, mark(fresh(), t.id, "available"), catalog(t)).state,
    "available",
  );
});
