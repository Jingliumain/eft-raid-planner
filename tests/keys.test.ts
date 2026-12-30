import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/data";
import { withKeyRules } from "../src/keyRules";
import {
  fresh,
  goalKeys,
  keyShopping,
  mark,
  missingKeys,
  pack,
  plans,
  reconcile,
  uid,
  type Objective,
  type Task,
} from "../src/model";
import { files } from "./fixtures";

const base = normalize(files, "regular", null, null);
const map = base.maps[0].id;
const first = base.tasks[0];
function target(id: string, props: Partial<Objective> = {}): Objective {
  return { ...first.objectives[0], id, ...props };
}
function quest(name: string, ...objectives: Objective[]): Task {
  return { ...first, id: name, name, en: name, objectives };
}
const testData = (...tasks: Task[]) => withKeyRules({ ...base, tasks });
const active = (...tasks: Task[]) =>
  tasks.reduce((p, t) => mark(p, t.id, "active"), fresh());

test("Customs: skip the indirect key, obsolete hand-in location and completed goals", () => {
  const dorm203 = "5938504186f7740991483f30",
    dorm214 = "5780cf942459777df90dcb72";
  const dorm303 = "593aa4be86f77457f56379f8",
    cabin = "5913611c86f77479e0084092";
  const teller = quest(
    "Shaking Up the Teller",
    target("safe", { type: "findQuestItem", keys: [[dorm203]] }),
    target("detour", { optional: true, keys: [[dorm214]] }),
  );
  const swag = quest(
    "Golden Swag",
    target("get", { type: "findQuestItem", keys: [[dorm303]] }),
    target("stash", { type: "plantItem", keys: [[cabin]] }),
  );
  swag.keys = [{ map, keys: [dorm303, cabin] }];
  const c = testData(teller, swag);
  const p = active(teller, swag);
  p.chosen = [swag.id];
  let plan = plans(c, p)[0];
  assert.equal(plan.ready.length, 0);
  assert.equal(plan.partial, 0);
  assert.equal(plan.candidates[0].goals.length, 1);
  assert.equal(plan.candidates[0].task.objectives[1].keyHint?.ids[0], dorm214);
  assert.deepEqual(
    missingKeys(plan.candidates, p, map).map((g) => g.ids),
    [[dorm203], [dorm303]],
  );
  assert.deepEqual(
    pack(plan.entries, p, map).goods.map(([, g]) => g.ids),
    [[dorm203], [dorm303]],
  );
  assert.equal(swag.objectives[1].keys[0][0], cabin);
  p.progress[uid(teller, teller.objectives[0])] = 1;
  p.progress[uid(swag, swag.objectives[0])] = 1;
  p.keys = [dorm303];
  plan = plans(c, p)[0];
  assert.equal(plan.ready.length, 1);
  assert.equal(plan.candidates.length, 1);
  assert.deepEqual(keyShopping(c, p).active, []);
  assert.deepEqual(
    pack(plan.entries, p, map).goods.map(([, g]) => g.ids),
    [[dorm303]],
  );
});

test("ignore window access, unreviewed keys and hand-ins for raid access", () => {
  const train = quest(
    "Chemical - Part 1",
    target("train", { type: "findQuestItem", keys: [["room"]] }),
    target("payment", { type: "giveItem", items: ["room"] }),
  );
  const c = testData(
    train,
    ...["Bad Rep Evidence", "Unreviewed"].map((name) =>
      quest(name, target("get", { type: "findQuestItem", keys: [["key"]] })),
    ),
  );
  const p = active(...c.tasks);
  p.rank = "所持鍵のみ";
  const plan = plans(c, p)[0];
  assert.equal(plan.ready.length, 3);
  assert.equal(plan.count, 3);
  assert.ok(plan.entries.slice(1).every((e) => e.goals[0].keyHint));
  assert.equal(pack(plan.entries, p, map).goods.length, 0);
  assert.deepEqual(missingKeys(plan.entries, p, map), []);
  assert.equal(keyShopping(c, p).active[0].uses[0].kind, "納品");
});

test("a locked spawn is conditional until the key is held or the item is collected", () => {
  const rea = "6582dc5740562727a654ebb1";
  const task = quest(
    "Properties All Around",
    target("agency", { type: "visit" }),
    target("document", {
      type: "findQuestItem",
      keys: [[rea]],
      points: [1, 2, 3].map((x) => ({ map, x, z: 4 })),
    }),
    target("handover", { type: "giveQuestItem" }),
  );
  const c = testData(task);
  const p = active(task);
  const plan = plans(c, p)[0];
  assert.equal(plan.count, 1);
  assert.equal(plan.entries[0].access, "conditional");
  assert.equal(plan.conditional, 1);
  assert.equal(plan.ready.length, 0);
  assert.equal(plan.partial, 0);
  assert.deepEqual(missingKeys(plan.entries, p, map), []);
  assert.deepEqual(pack(plan.entries, p, map).goods, []);
  const shopping = keyShopping(c, p);
  assert.deepEqual(shopping.active, []);
  assert.deepEqual(shopping.conditional[0].ids, [rea]);
  assert.equal(shopping.conditional[0].uses[0].goal.id, "document");
  assert.match(
    shopping.conditional[0].uses[0].goal.keyCondition!,
    /全6か所.*3か所/,
  );
  p.rank = "所持鍵のみ";
  assert.equal(plans(c, p)[0].count, 0);
  p.keys = [rea];
  const held = plans(c, p)[0];
  assert.equal(held.ready.length, 1);
  assert.equal(held.conditional, 0);
  assert.equal(held.count, 1);
  assert.deepEqual(keyShopping(c, p).conditional, []);
  p.keys = [];
  p.progress[uid(task, task.objectives[1])] = 1;
  assert.equal(plans(c, p)[0].ready.length, 1);
  assert.deepEqual(keyShopping(c, p).conditional, []);
});

test("other reviewed random spawns stay separate from guaranteed tasks and mandatory keys", () => {
  const c = testData(
    quest(
      "Beyond the Red Meat",
      target("beluga", {
        type: "findQuestItem",
        keys: [["64ccc1fe088064307e14a6f7"]],
      }),
    ),
    quest(
      "The Secret Recipe",
      target("meeting", {
        type: "findQuestItem",
        keys: [["64ccc206793ca11c8f450a38"]],
      }),
    ),
  );
  const p = active(...c.tasks);
  const plan = plans(c, p)[0];
  assert.equal(plan.conditional, 2);
  assert.equal(plan.ready.length, 0);
  assert.equal(keyShopping(c, p).active.length, 0);
  assert.equal(keyShopping(c, p).conditional.length, 2);
});

test("the whole map is counted before selection, one of two keys suffices, independent objectives allow partial progress", () => {
  const a = "5a145d4786f7744cbb6f4a12",
    b = "5a145d7b86f7744cbb6f4a13";
  const cargo = quest("Cargo X", target("pc", { keys: [[a, b]] }));
  const ksm = "5d947d4e86f774447b415895",
    smp = "5d947d3886f774447b415893";
  const disease = quest(
    "Disease History",
    target("left", { keys: [[ksm]] }),
    target("right", { keys: [[smp]] }),
  );
  const lex = "63a399193901f439517cafb6",
    sec = "63a397d3af870e651d58e65b";
  const car = quest(
    "Your Car Needs a Service",
    target("office", { keys: [[lex], [sec]] }),
    target("survive", { type: "extract" }),
  );
  const c = testData(cargo, disease, car);
  const p = active(...c.tasks);
  p.keys = [b, ksm, lex];
  p.chosen = [];
  p.rank = "所持鍵のみ";
  const plan = plans(c, p)[0];
  assert.equal(plan.count, 1);
  assert.equal(plan.partial, 1);
  assert.deepEqual(
    plan.candidates.map((e) => e.access),
    ["ready", "partial", "blocked"],
  );
  assert.deepEqual(
    missingKeys(plan.candidates, p, map).map((g) => g.ids),
    [[smp], [sec]],
  );
  p.progress[uid(disease, disease.objectives[1])] = 1;
  p.keys.push(sec);
  assert.equal(plans(c, p)[0].count, 3);
});

test("shopping list merges keys per task, filters future branches and separates placement from door keys", () => {
  const stash = quest(
    "Supervisor",
    target("place", { type: "plantItem", items: ["room"] }),
  );
  const later = quest(
    "Later",
    target("one", { type: "giveItem", items: ["room"] }),
  );
  const c = testData(
    stash,
    later,
    { ...later, id: "opposite", faction: "BEAR" },
    { ...later, id: "done" },
    { ...later, id: "failed" },
    { ...later, id: "excluded", excludes: ["done"] },
  );
  const p = mark(mark(active(stash), "done", "complete"), "failed", "failed");
  const shopping = keyShopping(c, p);
  assert.equal(shopping.active[0].uses[0].kind, "設置");
  assert.deepEqual(
    shopping.future[0].uses.map((u) => u.task.id),
    ["Later"],
  );
  const plan = plans(c, p)[0];
  assert.equal(plan.ready.length, 0);
  assert.deepEqual(
    pack(plan.entries, p, map).goods.map(([, g]) => g.kind),
    ["持込"],
  );
  p.keys = ["room"];
  assert.equal(plans(c, p)[0].ready.length, 1);
  assert.deepEqual(keyShopping(c, p), {
    active: [],
    future: [],
    conditional: [],
  });
  p.map = map;
  p.packed = [map + "持込|room|"];
  assert.deepEqual(reconcile(c, p, { ...p, keys: [] }).packed, []);
});

test("only the current step, local doors and map-specific marked rooms affect a raid", () => {
  const key = "664d4b0103ef2c61246afb56";
  const a = quest(
    "Between Two Fires [PVP ZONE]",
    target("go"),
    target("take", { type: "findQuestItem" }),
  );
  const b = quest("Between Two Fires [Season PvP]", target("go"));
  const t = quest(
    "They Are Already Here",
    target("now"),
    target("68e3b6156e7f1964549c75d4", { maps: [map, "b"], need: "key list" }),
  );
  t.story = true;
  const c = withKeyRules({
    ...base,
    tasks: [a, b, t],
    maps: [
      { ...base.maps[0], slug: "reserve" },
      { ...base.maps[0], id: "b", slug: "customs" },
    ],
  });
  const p = active(...c.tasks);
  const shopping = keyShopping(c, p);
  assert.deepEqual(
    shopping.active.map((g) => [g.ids, g.uses.length]),
    [[[key], 2]],
  );
  assert.equal(shopping.future[0].ids.length, 4);
  const step = c.tasks[2].objectives[1];
  assert.equal(goalKeys(step, map)[0].ids.length, 3);
  assert.equal(goalKeys(step, "b")[0].ids.length, 1);
  p.keys = [key, ...goalKeys(step, "b")[0].ids];
  p.progress[uid(t, t.objectives[0])] = 1;
  const ranks = plans(c, p);
  assert.equal(ranks.find((r) => r.map.id === "b")!.ready.length, 1);
  assert.equal(ranks.find((r) => r.map.id === map)!.ready.length, 2);
  assert.equal(
    pack(ranks.find((r) => r.map.id === "b")!.entries, p, "b").goods.length,
    1,
  );
});
