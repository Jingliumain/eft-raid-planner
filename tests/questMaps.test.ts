import assert from "node:assert/strict";
import test from "node:test";
import { normalize, readCatalog } from "../src/data";
import {
  fresh,
  plans,
  remaining,
  settle,
  uid,
  type Mode,
  type Profile,
} from "../src/model";
import { routePins } from "../src/route";
import { files } from "./fixtures";

const life = "657315e1dccd301f1301416a",
  bottle = "65817cabba2ba6ef71fc72ca";
const job = "64f5deac39e45b527a7c4232",
  kills = "64f5deac39e45b527a7c4235";
const obsolete = ["lighthouse", "customs", "reserve"];
const ground = ["ground-zero", "ground-zero-21"];
const valid = ["streets-of-tarkov", "shoreline", ...ground];
const spawns = [...ground, "lighthouse"];
const wire = {
  ...files,
  maps: {
    maps: [...obsolete, ...valid].map((id) => ({
      id,
      normalizedName: id,
      name: id,
      maxPlayerLevel: id === "ground-zero" ? 20 : 100,
    })),
  },
  tasks: {
    tasks: [
      {
        id: life,
        name: "life",
        normalizedName: "luxurious-life",
        map: ground[0],
        objectives: [
          {
            id: bottle,
            type: "findQuestItem",
            maps: spawns,
            questItem: "wine",
            possibleLocations: spawns.map((map) => ({
              map,
              positions: [{ x: 1, z: 2 }],
            })),
          },
        ],
      },
      {
        id: job,
        name: "job",
        normalizedName: "job-for-a-patriot",
        objectives: [
          {
            id: kills,
            type: "shoot",
            count: 10,
            description: "shoot",
            maps: obsolete,
            usingWeapon: ["ak12"],
            usingWeaponMods: [["scope", "suppressor"]],
          },
        ],
      },
    ],
  },
  tasks_en: { shoot: "Eliminate 20 PMCs on Lighthouse, Customs, or Reserve" },
};
function catalog(mode: Mode = "regular") {
  return normalize(wire, mode, null, null);
}
const player = {
  ...fresh(),
  level: 27,
  status: { [life]: "active", [job]: "active" } as const,
};

test("Luxurious Life keeps only level-appropriate Ground Zero wine pins and raid candidates", () => {
  const c = catalog();
  const wine = c.tasks[0].objectives[0];
  assert.deepEqual(wine.maps, ground);
  assert.deepEqual(
    wine.points.map((p) => p.map),
    ground,
  );
  for (const [level, area] of [
    [20, ground[0]],
    [21, ground[1]],
  ] as const) {
    const ranking = plans(c, { ...player, level });
    const [top] = ranking;
    assert.equal(top.map.id, area);
    assert.equal(top.score, 2);
    assert.deepEqual(
      routePins(top.entries, top.map).map((p) => p.goalId),
      [bottle],
    );
    for (const r of ranking.filter((r) => obsolete.includes(r.map.id))) {
      assert.equal(r.count, 0);
      assert.equal(r.score, 0);
    }
  }
});

test("Job for a Patriot uses one counter for three maps and keeps its loadout", () => {
  const c = catalog();
  const task = c.tasks[1],
    goal = task.objectives[0];
  assert.deepEqual(goal.maps, valid);
  assert.deepEqual(goal.weapons, ["ak12"]);
  assert.deepEqual(goal.mods, [["scope", "suppressor"]]);
  for (const description of [goal.en, goal.text]) {
    assert.match(description, /Streets of Tarkov.*Shoreline.*Ground Zero/);
    assert.doesNotMatch(description, /Customs|Lighthouse|Reserve|20 PMCs/);
  }
  const key = uid(task, goal);
  let p: Profile = { ...player, progress: { [key]: 4 } };
  for (const area of ["shoreline", ground[1], "streets-of-tarkov"]) {
    const plan = plans(c, p).find((r) => r.map.id === area)!;
    assert(plan.entries.some((e) => e.task === task));
    p = settle(p, plan.entries, { [key]: 2 }, "生還");
  }
  assert.equal(remaining(p, task, goal), 0);
  assert.deepEqual(p.progress, { [job + "/" + kills]: 10 });
  assert(!plans(c, p).some((r) => r.entries.some((e) => e.task === task)));
});

test("All modes repair v0.4.2 offline data and leave subsequent map updates alone", () => {
  for (const mode of ["regular", "pvp-season", "pve"] as const) {
    const c = catalog(mode);
    c.season = "sample";
    const wine = c.tasks[0].objectives[0],
      patriot = c.tasks[1].objectives[0];
    wine.maps = spawns;
    wine.points.push({ map: "lighthouse", x: 4, z: 5 });
    patriot.maps = [...obsolete].reverse();
    patriot.text = patriot.en = wire.tasks_en.shoot;
    const repaired = readCatalog(JSON.stringify(c), mode)!;
    assert.deepEqual(
      repaired.tasks.map((t) => t.objectives),
      catalog(mode).tasks.map((t) => t.objectives),
    );
    const updated = repaired.tasks[1].objectives[0];
    updated.maps = ["reserve", "streets-of-tarkov", "shoreline"];
    updated.text = "Updated objective";
    assert.deepEqual(
      readCatalog(JSON.stringify(repaired), mode)?.tasks,
      repaired.tasks,
    );
  }
});
