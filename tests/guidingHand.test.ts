import test from "node:test";
import assert from "node:assert/strict";
import { jaeger } from "../src/failedRetreat";
import { guidingKeywords, withGuidingHand } from "../src/guidingHand";
import { withKeyRules } from "../src/keyRules";
import {
  ancestors,
  fresh,
  gate,
  here,
  mark,
  pack,
  plans,
  settle,
  uid,
  visibleGoals,
  type Area,
  type Catalog,
  type Item,
  type Profile,
  type Task,
} from "../src/model";
import { routePins } from "../src/route";
import { matchesQuery } from "../src/search";
import { seasonProgress, untarSeason, withSeasonTasks } from "../src/season";
import { readBackup } from "../src/backup";

const knife = "6afee583485e0a6ca804e6bc";
const base: Catalog = {
  tasks: [],
  maps: [
    "reserve",
    "woods",
    "lighthouse",
    "customs",
    "interchange",
    "shoreline",
    "end-of-the-line",
    "factory",
  ].map(
    (slug) =>
      ({
        id: "map-" + slug,
        slug,
        name: slug,
        min: 0,
        max: 99,
        exits: [],
        locks: [],
        wiki: "",
      }) as Area,
  ),
  items: { [knife]: { id: knife, name: "Killer's knife", key: false } as Item },
  traders: { [jaeger]: "Jaeger", "5935c25fb3acc3127c3d8cd9": "Peacekeeper" },
  updated: 0,
  warnings: [],
};
const c = withKeyRules(withGuidingHand(base));
const [
  failed,
  trails,
  theMark,
  dark,
  blind,
  skin,
  invitation,
  price,
  trump,
  dead,
] = c.tasks;
const trials = [theMark, dark, blind];
const bunker = "map-end-of-the-line";
const profile = (): Profile => ({ ...fresh(), ll: { [jaeger]: 2 } });
const at = (task: Task, map: string) => ({
  task,
  goals: here(task, profile(), map),
});
test("shared, searchable End of the Line unlocks are distinct from post-unlock quests and season tasks", () => {
  for (const raw of [base, withSeasonTasks({ ...base, season: untarSeason })]) {
    const catalog = withGuidingHand(raw);
    const match = (q: string) =>
      catalog.tasks.filter((t) => matchesQuery(guidingKeywords(t), q));
    const series = match("EOTL");
    assert.equal(series.length, 10);
    assert.equal(match("End of the Line").length, 10);
    assert.equal(match("新マップ解放").length, 7);
    assert.equal(match("解放後").length, 3);
    assert.ok(
      series.every(
        (t) => t.announced && !t.seasonal && !t.kappa && t.trader === jaeger,
      ),
    );
    assert.equal(new Set(series.map((t) => t.id)).size, 10);
    assert.equal(withGuidingHand(catalog).tasks.length, raw.tasks.length + 10);
    assert.equal(
      match("EOTL")[1].wiki,
      "https://tarkovwiki.com/quests/the-guiding-hand-trails",
    );
  }
  assert.equal(base.tasks.length, 0);
});
test("Trails: three separate transit landmarks, no destination raid required, reading progress survives backup", () => {
  let p = mark(profile(), trails.id, "active");
  assert.equal(trails.id, "6afff81825e7cd0e1237ebbb");
  assert.deepEqual(
    plans(c, p)
      .filter((r) => r.count)
      .map((r) => r.map.slug)
      .sort(),
    ["customs", "lighthouse", "woods"],
  );
  for (const map of c.maps.filter((m) => here(trails, p, m.id).length)) {
    const entry = at(trails, map.id),
      [o] = entry.goals;
    assert.equal(entry.goals.length, 1);
    assert.equal(o.type, "visit");
    const pins = routePins([entry], map);
    assert.equal(pins.length, 1);
    assert.match(pins[0].landmark!, /移動地点/);
    p = settle(p, [entry], { [uid(trails, o)]: 1 }, "生還");
    assert.equal(here(trails, p, map.id).length, 0);
  }
  assert.equal(visibleGoals(trails, p).length, 0);
  assert.deepEqual(
    readBackup(JSON.stringify({ version: 1, profiles: { regular: p } }))
      .profiles.regular,
    p,
  );
});
test("three parallel trials feed the report, which must itself be handed in before Invitation", () => {
  let p = profile();
  assert.equal(gate(trails, p, c).state, "locked");
  p = mark(p, failed.id, "complete");
  assert.equal(gate(trails, p, c).state, "available");
  assert.equal(gate(trails, { ...p, ll: { [jaeger]: 1 } }, c).state, "locked");
  p = mark(p, trails.id, "complete");
  for (const t of [...trials, skin])
    assert.equal(gate(t, p, c).state, "available");
  assert.deepEqual(
    ancestors(c.tasks, profile(), [skin.id]).sort(),
    [failed.id, trails.id].sort(),
  );
  assert.deepEqual(
    ancestors(c.tasks, profile(), [invitation.id]).sort(),
    [failed, trails, ...trials, skin].map((t) => t.id).sort(),
  );
  p = mark(p, skin.id, "active");
  assert.ok(plans(c, p).every((r) => !r.count));
  for (const [i, t] of trials.entries()) {
    p = mark(p, t.id, "complete");
    assert.equal(visibleGoals(skin, p).length, 2 - i);
  }
  assert.equal(gate(invitation, p, c).state, "locked");
  p = mark(p, skin.id, "complete");
  for (const t of [invitation, price, trump, dead]) {
    assert.equal(gate(t, p, c).state, "available");
    p = mark(p, t.id, "complete");
  }
});
test("knife per map, night kills per map and one shared PMC count", () => {
  for (const map of ["map-reserve", "map-lighthouse", "map-shoreline"]) {
    const entry = at(theMark, map),
      [o] = entry.goals;
    const goods = pack([entry], profile(), map).goods;
    assert.equal(goods.length, 1);
    assert.equal(goods[0][1].n, 1);
    assert.deepEqual(goods[0][1].ids, [knife]);
    assert.equal(o.fir, false);
    assert.ok(o.points[0].landmark);
  }
  const night = at(dark, "map-woods");
  assert.equal(dark.objectives.length, 4);
  assert.ok(dark.objectives.every((o) => o.count === 3));
  assert.equal(
    pack([night], profile(), "map-woods").goods[0][1].text,
    "22時〜6時",
  );
  const p = settle(
    profile(),
    [night],
    { [uid(dark, night.goals[0])]: 3 },
    "生還",
  );
  assert.equal(here(dark, p, "map-woods").length, 0);
  assert.equal(here(dark, p, "map-interchange").length, 1);
  assert.equal(blind.objectives.length, 1);
  assert.equal(blind.objectives[0].count, 2);
  assert.deepEqual(blind.objectives[0].maps, [
    "map-woods",
    "map-lighthouse",
    "map-reserve",
  ]);
  assert.equal(at(blind, "map-factory").goals.length, 0);
});
test("Invitation uses either of two Woods entrances; optional rooms, tunnel map and handovers are not raid goals", () => {
  const woods = at(invitation, "map-woods");
  assert.equal(woods.goals.length, 1);
  assert.equal(woods.goals[0].points.length, 2);
  assert.match(woods.goals[0].need!, /Audio recorder/);
  const trip = at(invitation, bunker);
  assert.equal(trip.goals.length, 4);
  assert.ok(
    trip.goals.every(
      (o) => !o.optional && !o.type.startsWith("give") && !o.points.length,
    ),
  );
  assert.equal(invitation.objectives.filter((o) => o.optional).length, 3);
  const take = trip.goals.filter((o) => o.type === "findQuestItem");
  assert.equal(take.length, 2);
  const p = settle(
    profile(),
    [trip],
    { [uid(invitation, take[0])]: 1 },
    "死亡",
  );
  assert.equal(
    visibleGoals(invitation, p).length,
    invitation.objectives.length,
  );
  for (const t of [price, trump, dead]) {
    assert.ok(
      t.objectives.every(
        (o) => o.type.startsWith("give") || o.maps.join("") === bunker,
      ),
    );
    assert.equal(at(t, "map-woods").goals.length, 0);
  }
});
test("official tasks replace fallbacks individually and remap requirements, trial links and saved statuses", () => {
  const api = [
    {
      ...trails,
      id: "new-trails",
      name: "日本語",
      en: "The Guiding Hand – Trails [PVE ZONE]",
      xp: 30000,
      announced: undefined,
    },
    { ...blind, id: "new-blind", announced: undefined },
    { ...trump, en: "renamed", announced: undefined },
  ];
  const current = withGuidingHand({ ...base, tasks: api });
  assert.equal(current.tasks.length, 10);
  assert.equal(current.tasks.find((t) => t.id === "new-trails")?.xp, 30000);
  assert.equal(
    current.tasks.find((t) => t.id === dark.id)?.req[0].task,
    "new-trails",
  );
  const s = current.tasks.find((t) => t.id === skin.id)!;
  const old = mark(
    mark(profile(), trails.id, "complete", 123),
    blind.id,
    "complete",
  );
  const updated = seasonProgress(current, old);
  assert.equal(updated.completedAt["new-trails"], 123);
  assert.equal(visibleGoals(s, updated).length, 2);
  assert.equal(old.status[trails.id], "complete");
  assert.equal(
    seasonProgress(current, mark(old, "new-trails", "active")).status[
      "new-trails"
    ],
    "active",
  );
});
test("older catalogs never create unrestricted kill goals or bogus items", () => {
  const old = withGuidingHand({
    ...base,
    maps: base.maps.filter(
      (m) => !["interchange", "end-of-the-line"].includes(m.slug),
    ),
    items: {},
  });
  assert.equal(
    old.tasks.some((t) => t.id === dark.id || t.id === invitation.id),
    false,
  );
  assert.equal(
    old.tasks.find((t) => t.id === theMark.id)?.objectives[0].need,
    "Killer's knife",
  );
  assert.equal(withGuidingHand({ ...base, traders: {} }).tasks.length, 0);
});
