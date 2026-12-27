import { files, geometry, story } from "./fixtures";
import { normalize } from "../src/data";
import { exitDetails } from "../src/extracts";
import { here, pack, type Area } from "../src/model";
import test from "node:test";
import assert from "node:assert/strict";
import { fresh, gate, mark, type Catalog } from "../src/model";
import { readBackup, seasonCopy } from "../src/backup";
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
  const [peace, , , , drops] = c.tasks;
  assert.equal(gate(peace, fresh(), c).state, "check");
  assert.equal(gate(drops, fresh(), c).state, "locked");
  const done = mark(fresh(), peace.id, "complete");
  assert.equal(gate(drops, done, c).state, "check");
  assert.deepEqual(drops.objectives, []);
  assert.equal(withSeasonTasks(c).tasks.length, 10);
});

test("published task replaces a placeholder and inherits saved status without overwriting a real entry", () => {
  const [peace, , , , drops] = withSeasonTasks(base).tasks;
  const api = {
    ...peace,
    id: "real",
    en: peace.en + " [UNTAR CONTROL]",
    name: "translated",
    announced: undefined,
    xp: 555,
  };
  const c = withSeasonTasks({ ...base, tasks: [api] });
  assert.equal(c.tasks.length, 10);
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

test("season goals count shared kills and only the remaining supplies for this map", () => {
  const maps = ["customs", "interchange", "woods", "reserve"].map(
    (slug) => ({ slug, id: slug }) as Area,
  );
  const c = withSeasonTasks({ ...base, maps });
  const p = fresh(),
    peace = c.tasks.find((t) => t.id === "untar-peace")!,
    cable = c.tasks.find((t) => t.id === "untar-cable")!;
  assert.equal(here(peace, p, "woods")[0].count, 5);
  assert.equal(here(peace, p, "reserve").length, 0);
  assert.equal(gate(cable, p, c).state, "locked");
  const count = (map: string) =>
    pack([{ task: cable, goals: here(cable, p, map) }], p, map).goods[0][1].n;
  assert.equal(count("customs"), 2);
  p.progress["untar-cable/shack"] = 1;
  assert.equal(count("customs"), 1);
  assert.equal(count("interchange"), 2);
  assert.equal(here(cable, p, "woods").length, 0);
});

test("seasonal cars replace only matching pins, reveal EUR and keep reports out of regular mode", () => {
  const position = { x: 1, z: 2 },
    faction = "pmc";
  const car = { name: "Dorms V-Ex", position, faction };
  const area = {
    slug: "customs",
    exits: [
      car,
      {
        ...car,
        name: "UN Dorms V-Ex",
        transferItem: { item: "569668774bdc2da2298b4568", count: 150 },
      },
      { ...car, name: "Trailer Park", position: { x: 3, z: 4 } },
    ],
  } as Area;
  const exits = exitDetails(area, base);
  assert.equal(exits.length, 2);
  assert.match(exits[0].info, /150 EUR/);
  assert.match(exits[1].info, /GPS/);
  const normal = exitDetails(area, { ...base, season: undefined });
  assert.equal(normal[0].name, "Dorms V-Ex");
  assert.equal(normal[1].info, "");
  assert.equal(area.exits.length, 3);
});

test("Work Smarter only uses the Customs instance of the duplicated exit777 zone", () => {
  const data = {
    ...files,
    tasks: {
      tasks: [
        {
          id: "smart",
          name: "smart",
          normalizedName: "work-smarter",
          map: "sandbox",
          trader: "vendor",
          objectives: [
            {
              type: "visit",
              id: "visit",
              maps: ["sandbox", "other"],
              zones: ["sandbox", "other"].map((map) => ({
                map,
                id: "exit777",
                position: { x: 1, z: 1 },
              })),
            },
          ],
        },
      ],
    },
  };
  const obj = normalize(data, "regular", geometry, story).tasks[0]
    .objectives[0];
  assert.deepEqual(obj.maps, ["sandbox"]);
  assert.deepEqual(
    obj.points.map((p) => p.map),
    ["sandbox"],
  );
});

test("a unique published kill goal inherits the partial counter and chosen task", () => {
  const c = { ...base, maps: [{ id: "woods", slug: "woods" } as Area] };
  const peace = withSeasonTasks(c).tasks.find((t) => t.id === "untar-peace")!;
  const official = {
    ...peace,
    id: "real",
    announced: undefined,
    objectives: [{ ...peace.objectives[0], id: "published" }],
  };
  const catalog = withSeasonTasks({ ...c, tasks: [official] });
  const p = mark(fresh(), peace.id, "active");
  p.progress["untar-peace/scavs"] = 3;
  p.chosen = [peace.id];
  const next = seasonProgress(catalog, p);
  assert.deepEqual(next.chosen, ["real"]);
  assert.deepEqual(next.progress, { "real/published": 3 });
  assert.deepEqual(p.progress, { "untar-peace/scavs": 3 });
});

test("Rerouting has two Woods raid goals and a separate handover after Lay the Cable", () => {
  const c = withSeasonTasks({
    ...base,
    maps: [{ slug: "woods", id: "w" } as Area],
  });
  const t = c.tasks.find((t) => t.id === "untar-rerouting")!;
  assert.equal(gate(t, fresh(), c).state, "locked");
  assert.equal(
    gate(t, mark(fresh(), "untar-cable", "complete"), c).state,
    "check",
  );
  assert.deepEqual(
    here(t, fresh(), "w").map((o) => [o.type, o.count]),
    [
      ["findQuestItem", 1],
      ["shoot", 10],
    ],
  );
  assert.equal(here(t, fresh(), "customs").length, 0);
  assert.equal(t.objectives.find((o) => o.type === "giveQuestItem")?.count, 1);
});

test("normal PvP copies only matching tasks, counters, profile data and keys, once", () => {
  const c = {
    ...normalize(files, "pvp-season", geometry, story),
    season: "example",
  };
  const source = {
    ...mark(mark(fresh(), "sample0", "complete", 123), "missing", "failed"),
    setup: true,
    level: 22,
    prestige: 1,
    faction: "BEAR" as const,
    progress: {
      "sample0/obj0": 2,
      "sample0/deleted": 1,
      "story-test/step": 0,
      "missing/other": 1,
    },
    keys: ["room", "deleted"],
    ll: { vendor: 2 },
    rep: { vendor: 0.12 },
    chosen: ["missing"],
    packed: ["old"],
  };
  const original = structuredClone(source);
  const empty = fresh();
  const copy = seasonCopy(c, source, empty);
  assert.deepEqual(
    [copy.copied, copy.missing, copy.kept, copy.changed],
    [2, 1, 0, true],
  );
  assert.deepEqual(copy.profile, {
    ...mark(fresh(), "sample0", "complete", 123),
    setup: true,
    level: 22,
    prestige: 1,
    faction: "BEAR",
    progress: { "sample0/obj0": 1, "story-test/step": 0 },
    keys: ["room"],
    ll: { vendor: 2 },
    rep: { vendor: 0.12 },
  });
  assert.equal(seasonCopy(c, source, copy.profile).changed, false);
  assert.deepEqual(source, original);
  assert.deepEqual(empty, fresh());
  assert.throws(() => seasonCopy({ ...c, season: undefined }, source, empty));
});

test("existing season quests, chapter progress, traders and character take precedence", () => {
  const c = {
    ...normalize(files, "pvp-season", geometry, story),
    season: "example",
  };
  const source = {
    ...mark(mark(fresh(), "sample0", "complete"), "sample1", "active"),
    level: 25,
    rep: { vendor: 1 },
    progress: { "sample0/obj0": 1, "story-test/step": 1 },
  };
  const target = {
    ...mark(mark(fresh(), "sample0", "active"), "untar-peace", "complete", 42),
    level: 18,
    faction: "BEAR" as const,
    rep: { vendor: 0 },
    progress: { "story-test/step": 0 },
  };
  const before = structuredClone(target);
  const copy = seasonCopy(c, source, target);
  assert.equal(copy.kept, 2);
  assert.equal(copy.copied, 1);
  assert.deepEqual(copy.profile, mark(before, "sample1", "active"));
  assert.deepEqual(target, before);
});
