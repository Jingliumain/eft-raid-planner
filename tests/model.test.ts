import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  orderTasks,
  defaultTaskOrder,
  readTaskOrder,
  type TaskOrder,
  taskLocation,
  ancestors,
  mark,
  gate,
  pack,
  splitSupplies,
  plans,
  selectedEntries,
  settle,
  uid,
  visibleGoals,
  type Task,
  type Objective,
  type Catalog,
  type Area,
} from "../src/model";
import { readBackup, readCatalog, normalize } from "../src/data";
import { reconcile } from "../src/model";
import { preview, saveQueue } from "../src/backup";
import { files, geometry, story } from "./fixtures";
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
test("separate carry items, pickups and raid restrictions without changing saved check keys", () => {
  const goals = [
    goal("get", {
      type: "findQuestItem",
      items: ["journal"],
      keys: [["office"]],
    }),
    goal("place", { type: "plantQuestItem", items: ["letter"] }),
    goal("collect", { type: "findItem", items: ["wire"], fir: true, count: 3 }),
    goal("early", { type: "findQuestItem", text: "報告書を回収する" }),
    goal("fight", {
      type: "shoot",
      weapons: ["rifle"],
      mods: [["scope"]],
      wear: [["hat"]],
      avoid: ["vest"],
      hours: [8, 9],
    }),
    goal("story", { type: "story", need: "Toolset" }),
    goal("extra", { type: "findItem", items: ["optional"], optional: true }),
    goal("done", { type: "findItem", items: ["already"] }),
  ];
  const t = task("demo", { announced: true, objectives: goals });
  const p = fresh();
  p.progress = { "demo/collect": 1, "demo/done": 1 };
  const { goods } = pack([{ task: t, goals }], p, "a");
  const { bring, collect, conditions } = splitSupplies(goods);
  assert.deepEqual(
    bring.map(([, v]) => v.kind),
    ["鍵", "持込", "武器", "パーツ", "着用", "指定品"],
  );
  assert.equal(bring[1][0], "持込|letter|");
  assert.deepEqual(
    collect.map(([key, v]) => [key, v.n]),
    [
      ["現地回収|journal|", 1],
      ["現地 FIR|wire|", 2],
      ["現地回収||報告書を回収する", 1],
    ],
  );
  assert.deepEqual(
    conditions.map(([, v]) => v.kind),
    ["装備禁止", "時間"],
  );
  assert.equal(bring.length + collect.length + conditions.length, goods.length);
  assert.deepEqual(splitSupplies([]), {
    bring: [],
    collect: [],
    conditions: [],
  });
});
test("collect a quest item on site before preparing to place it, within the same task only", () => {
  const stash = goal("stash", { type: "plantQuestItem", items: ["cover"] });
  const find = goal("find", { type: "findQuestItem", items: ["cover"] });
  const t = task("Hobby Club", { objectives: [stash, find] });
  const p = fresh();
  const lists = (entries: { task: Task; goals: Objective[] }[]) =>
    splitSupplies(pack(entries, p, "a").goods);
  const both = [{ task: t, goals: [stash, find] }];
  assert.deepEqual(lists(both).bring, []);
  assert.equal(lists(both).collect.length, 1);
  assert.equal(
    lists([...both, { task: task("other"), goals: [stash] }]).bring[0][1].n,
    1,
  );
  assert.equal(lists([{ task: t, goals: [stash] }]).bring.length, 1);
  p.progress[uid(t, find)] = 1;
  assert.deepEqual(lists(both).collect, []);
  assert.equal(lists(both).bring[0][0], "持込|cover|");
});
test("required outfit pairs stay together, other gear alternatives stay separate", () => {
  const goals = [
    goal("wear", { wear: [["a"], ["b"]] }),
    goal("avoid", { avoid: ["b"] }),
  ];
  for (const title of ["Dandies", "The Good Times - Part 1", "Other"]) {
    const { goods, conflicts } = pack(
      [{ task: task(title), goals }],
      fresh(),
      "a",
    );
    assert.equal(goods[0][0], "着用||a|b");
    assert.equal(goods[0][1].text, title === "Other" ? "a|b" : "a+b");
    assert.equal(conflicts.length, title === "Other" ? 0 : 1);
  }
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

test("v1 requires each field before replacement, including across modes", () => {
  const current = mark(fresh(), "a", "complete");
  const a = {
    version: 1,
    profiles: {
      regular: current,
      pve: fresh(),
      "pvp-season:s1": mark(fresh(), "b", "active"),
    },
  };
  assert.deepEqual(readBackup(JSON.stringify(a)), a);
  for (const k of Object.keys(fresh())) {
    const bad = { ...a.profiles, pve: { ...fresh(), [k]: undefined } };
    assert.throws(
      () => readBackup(JSON.stringify({ version: 1, profiles: bad })),
      /必須/,
    );
  }
  for (const x of [null, [], {}, 12, "x", { ...fresh(), packed: [1] }])
    assert.throws(() =>
      readBackup(JSON.stringify({ version: 1, profiles: { regular: x } })),
    );
  const msg = preview(
    { ...a, version: 1 },
    { version: 1, profiles: { regular: fresh() } },
  );
  assert.match(msg, /PvE.*削除/);
  assert.match(msg, /Lv\.1・鍵 0個/);
  assert.match(msg, /完了 1 件/);
  assert.match(msg, /進行中 1 件/);
});
test("writer serializes replacements, reports failures and can retry", async () => {
  const a = { version: 1 as const, profiles: { regular: fresh() } };
  const b = {
    version: 1 as const,
    profiles: { regular: mark(fresh(), "x", "active") },
  };
  const calls: string[] = [];
  const save = saveQueue(async (next, prior) => {
    if (prior) assert.deepEqual(JSON.parse(prior), a);
    await Promise.resolve();
    calls.push(next);
    if (calls.length === 2) throw Error("disk");
  });
  const first = save(a),
    fail = save(b, a),
    retry = save(b, a);
  await first;
  await assert.rejects(fail, /disk/);
  await retry;
  assert.deepEqual(
    calls.map((s) => JSON.parse(s)),
    [a, b, b],
  );
});
test("preserve selected goals and only recheck increased or removed supplies", () => {
  const make = (id: string) =>
    task(id, {
      objectives: [
        goal(id, { type: "mark", items: ["marker"], keys: [["key"]] }),
      ],
    });
  const c = catalog(make("one"), make("two"), task("other"));
  let p = mark(mark(fresh(), "one", "active"), "two", "active");
  p.map = "a";
  p.chosen = ["one"];
  p.packed = ["a鍵|key|", "a持込|marker|"];
  const updated = mark(p, "other", "complete");
  assert.deepEqual(updated.packed, p.packed);
  assert.deepEqual(reconcile(c, p, updated).chosen, ["one"]);
  assert.deepEqual(reconcile(c, p, updated).packed, p.packed);
  const extra = reconcile(c, p, { ...p, chosen: ["one", "two"] });
  assert.deepEqual(extra.packed, ["a鍵|key|"]);
  const less = reconcile(
    c,
    { ...extra, packed: p.packed },
    mark({ ...extra, packed: p.packed }, "one", "complete"),
  );
  assert.deepEqual(less.chosen, ["two"]);
  assert.deepEqual(less.packed, p.packed);
  const none = reconcile(c, less, { ...less, chosen: [] });
  assert.deepEqual(none.packed, []);
  assert.deepEqual(none.chosen, []);
});
test("task names fall back to English for ID placeholders in both the feed and offline cache", () => {
  const id = "639872f9decada40426d3447";
  const title = "Gunsmith - OP-SKS";
  const name = id + " name";
  const catalog = normalize(
    {
      ...files,
      tasks: {
        tasks: [
          {
            id,
            name,
            normalizedName: "gunsmith-op-sks",
            objectives: [
              { id: "spec", type: "buildWeapon", description: "goal" },
            ],
          },
          {
            id: "other",
            name: "other name",
            objectives: [{ id: "place", type: "visit" }],
          },
        ],
      },
      tasks_ja: {
        [name]: id,
        goal: "指定の仕様に改造する",
        "other name": "別の依頼",
      },
      tasks_en: {
        [name]: title,
        goal: "Modify",
        "other name": "Another quest",
      },
    },
    "regular",
    null,
    null,
  );
  const [task, other] = catalog.tasks;
  assert.equal(task.name, title);
  assert.equal(task.en, title);
  assert.equal(other.name, "別の依頼");
  assert.equal(task.objectives[0].text, "指定の仕様に改造する");
  const profile = mark(fresh(), id, "active");
  for (const placeholder of [id, name, "  "]) {
    const saved = JSON.stringify({
      ...catalog,
      tasks: [{ ...task, name: placeholder }, other],
    });
    const restored = readCatalog(saved, "regular")!;
    assert.equal(restored.tasks[0].name, title);
    assert.equal(restored.tasks[0].id, id);
    assert.equal(restored.tasks[1].name, other.name);
    assert.equal(gate(restored.tasks[0], profile, restored).state, "active");
  }
});

test("corrupt cached catalogs are discarded without accepting empty season IDs", () => {
  const c = normalize(files, "regular", geometry, story);
  assert(readCatalog(JSON.stringify(c), "regular"));
  for (const s of [
    "{",
    "null",
    "{}",
    JSON.stringify({ ...c, maps: [{}] }),
    JSON.stringify({ ...c, tasks: [] }),
  ])
    assert.equal(readCatalog(s, "regular"), undefined);
  assert.equal(readCatalog(JSON.stringify(c), "pvp-season"), undefined);
});

test("location order uses the task map, keeps ties stable, and leaves the original list intact", () => {
  const maps = [
    "Customs",
    "Interchange",
    "Woods",
    "Ground Zero",
    "Ground Zero 21+",
  ].map(
    (name) =>
      ({
        id: name,
        name,
        slug: name === "Ground Zero 21+" ? "ground-zero-21" : name,
      }) as Area,
  );
  const tasks = [
    task("first", { location: "Ground Zero" }),
    task("second", { location: "Ground Zero" }),
    task("aquarius", { location: "Customs" }),
    task("supply", { location: "Woods" }),
    task("supplier", { location: null }),
    task("fuel", { location: "Interchange" }),
    task("pending", { announced: true }),
  ];
  const ids = (order: "asc" | "desc" | "default") =>
    orderTasks(tasks, { maps, traders: {} }, fresh(), readTaskOrder(order)).map(
      (r) => r.task.id,
    );
  assert.deepEqual(ids("desc"), [
    "supply",
    "fuel",
    "first",
    "second",
    "aquarius",
    "supplier",
    "pending",
  ]);
  assert.deepEqual(ids("asc"), [
    "supplier",
    "aquarius",
    "first",
    "second",
    "fuel",
    "supply",
    "pending",
  ]);
  assert.deepEqual(ids("default"), [
    "first",
    "second",
    "aquarius",
    "supply",
    "supplier",
    "fuel",
    "pending",
  ]);
  const cached = task("old", {
    objectives: [goal("visit", { maps: ["Ground Zero", "Ground Zero 21+"] })],
  });
  assert.equal(taskLocation(cached, maps), "Ground Zero");
});

test("task order pins only active rows, sorts within groups and remembers the choice", () => {
  const c = { maps: [], traders: { z: "Jaeger", a: "Skier" } };
  const tasks = [
    task("Bravo 10", { min: 4, trader: "a" }),
    task("Delta", { min: 0, trader: "z" }),
    task("Bravo 2", { min: 1, trader: "z" }),
    task("Alpha", { min: 18, trader: "a" }),
  ];
  const p = mark(
    mark(mark(fresh(), "Delta", "active"), "Alpha", "active"),
    "Bravo 2",
    "complete",
  );
  const sorted = (changes: Partial<TaskOrder> = {}) =>
    orderTasks(tasks, c, p, { ...defaultTaskOrder, ...changes }).map(
      (r) => r.task.id,
    );
  assert.deepEqual(sorted(), ["Delta", "Alpha", "Bravo 10", "Bravo 2"]);
  assert.deepEqual(sorted({ by: "name" }), [
    "Alpha",
    "Delta",
    "Bravo 2",
    "Bravo 10",
  ]);
  assert.deepEqual(sorted({ by: "trader" }), [
    "Delta",
    "Alpha",
    "Bravo 2",
    "Bravo 10",
  ]);
  assert.deepEqual(sorted({ by: "level", direction: "desc" }), [
    "Alpha",
    "Delta",
    "Bravo 10",
    "Bravo 2",
  ]);
  const all: TaskOrder = { activeFirst: false, by: "level", direction: "asc" };
  assert.deepEqual(sorted(readTaskOrder(JSON.stringify(all))), [
    "Bravo 2",
    "Bravo 10",
    "Alpha",
    "Delta",
  ]);
  assert.deepEqual(
    sorted({ activeFirst: false }),
    tasks.map((t) => t.id),
  );
  assert.deepEqual(readTaskOrder("desc"), {
    activeFirst: true,
    by: "location",
    direction: "desc",
  });
  for (const bad of [
    undefined,
    "default",
    "{",
    JSON.stringify({ ...all, by: "unknown" }),
  ])
    assert.deepEqual(readTaskOrder(bad), defaultTaskOrder);
});

test("cache retains the difference between any map and objectives on a particular map", () => {
  const c = normalize(files, "regular", geometry, story);
  const saved = readCatalog(JSON.stringify(c), "regular")!;
  assert.equal(taskLocation(saved.tasks[0], saved.maps), "Ground Zero");
  assert.equal(taskLocation(saved.tasks[1], saved.maps), "任意のマップ");
  assert.deepEqual(saved.tasks[1].objectives[0].maps, ["sandbox"]);
});

test("key-ready counts rank Woods 15 above Customs 14/17 and Shoreline 13/16", () => {
  const destinations = [
    ["Customs", 17, 14],
    ["Shoreline", 16, 13],
    ["Woods", 15, 15],
  ] as const;
  const tasks = destinations.flatMap(([map, count, ready]) =>
    Array.from({ length: count }, (_, i) =>
      task(map + i, {
        xp: i < ready ? 200 : 50000,
        kappa: true,
        objectives: [
          goal("visit", { maps: [map], keys: i < ready ? [] : [["dorm"]] }),
        ],
      }),
    ),
  );
  const c = catalog(...tasks);
  c.maps = destinations.map(([id]) => ({ ...c.maps[0], name: id, id }));
  const p = tasks.reduce((p, t) => mark(p, t.id, "active"), fresh());
  for (const rank of [
    "同時進行",
    "経験値",
    "Kappa",
    "後続解放",
    "ストーリー",
    "所持鍵のみ",
  ] as const) {
    const ranked = plans(c, { ...p, rank });
    assert.deepEqual(
      ranked.map((r) => r.map.name),
      ["Woods", "Customs", "Shoreline"],
    );
    assert.deepEqual(
      ranked.map((r) => r.xp),
      [3000, 2800, 2600],
    );
  }
  const customs = plans(c, p)[1];
  assert.equal(selectedEntries(customs, null).length, 14);
  assert.equal(selectedEntries(customs, []).length, 0);
  assert.equal(selectedEntries(customs, ["Customs16"])[0].access, "blocked");
  const owned = plans(c, { ...p, keys: ["dorm"] })[0];
  assert.equal(owned.map.name, "Customs");
  assert.equal(selectedEntries(owned, null).length, 17);
});

test("optional tasks stay in detail only, preserve progress and never make key-locked tasks ready", () => {
  const optional = goal("optional", { optional: true, maps: ["a", "b"] });
  const lock = goal("locked", { keys: [["key"]] });
  const fight = goal("fight", { text: "任意のボスを倒す" });
  const c = catalog(
    task("blocked", { objectives: [lock, optional] }),
    task("partial", { objectives: [lock, fight] }),
    task("conditional", {
      objectives: [{ ...lock, keyCondition: "出現位置による" }],
    }),
    task("follow", { req: [{ task: "blocked", status: ["complete"] }] }),
  );
  const p = c.tasks
    .slice(0, 3)
    .reduce((p, t) => mark(p, t.id, "active"), fresh());
  const [a, b] = plans(c, p);
  assert.equal(a.map.id, "a");
  assert.deepEqual(
    a.entries.map((e) => e.access),
    ["blocked", "partial", "conditional"],
  );
  assert.equal(a.ready.length, 0);
  assert.equal(a.entries[0].goals.length, 1);
  assert.equal(a.entries[1].goals[1].text, "任意のボスを倒す");
  assert.equal(b.count, 0);
  assert.equal(a.unlock, 0);
  assert.equal(visibleGoals(c.tasks[0], p).length, 2);
  assert.equal(plans(c, { ...p, keys: ["key"] })[0].unlock, 1);
});

test("raid completion only marks explicitly submitted active entries, preserving counters and outcome rules", () => {
  const c = catalog(
    task("one", {
      objectives: [
        goal("kill", { type: "shoot", count: 4 }),
        goal("recover", { type: "findQuestItem" }),
      ],
    }),
    task("two"),
    task("other"),
  );
  const p = c.tasks.reduce((p, t) => mark(p, t.id, "active"), fresh());
  p.progress = { "one/kill": 1, "one/optional": 1 };
  const entries = plans(c, p)[0].entries.slice(0, 2);
  const next = settle(
    p,
    entries,
    { "one/kill": 1, "one/recover": 1, "two/two": 1 },
    "死亡",
    ["one", "other"],
  );
  assert.deepEqual(next.status, {
    one: "complete",
    two: "active",
    other: "active",
  });
  assert(next.completedAt.one > 0);
  assert.deepEqual(next.progress, {
    "one/kill": 2,
    "one/optional": 1,
    "two/two": 1,
  });
  assert.equal(p.status.one, "active");
  assert.deepEqual(p.completedAt, {});
});

test("map changes clear previous choices but a direct task jump includes the requested locked target", () => {
  const c = catalog(
    task("a"),
    task("b", {
      objectives: [goal("item", { maps: ["b"], keys: [["key"]] })],
    }),
  );
  const p = mark(mark(fresh(), "a", "active"), "b", "active");
  p.map = "a";
  p.chosen = ["a"];
  p.packed = ["a持込|marker|"];
  const auto = reconcile(c, p, { ...p, map: "b" });
  assert.equal(auto.chosen, null);
  assert.deepEqual(auto.packed, []);
  assert.equal(selectedEntries(plans(c, auto)[1], auto.chosen).length, 0);
  const jump = reconcile(c, p, { ...p, map: "b", chosen: ["b"] });
  assert.deepEqual(jump.chosen, ["b"]);
  assert.deepEqual(jump.packed, []);
});
