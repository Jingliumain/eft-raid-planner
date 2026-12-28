import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  gate,
  here,
  mark,
  pack,
  uid,
  type Area,
  type Catalog,
} from "../src/model";
import { seasonCopy } from "../src/backup";
import { ref, skier, unlocksRef, partTwo } from "../src/ref";
import { withSeasonTasks, seasonProgress, untarSeason } from "../src/season";

const base: Catalog = {
  season: untarSeason,
  updated: 0,
  warnings: [],
  tasks: [],
  items: {},
  traders: {
    [ref]: "Ref",
    [skier]: "Skier",
    "5935c25fb3acc3127c3d8cd9": "Peacekeeper",
    "579dc571d53a0658a154fbec": "Fence",
    "638f541a29ffd1183d187f57": "Lightkeeper",
  },
  maps: [
    "customs",
    "reserve",
    "ground-zero",
    "ground-zero-21",
    "streets-of-tarkov",
  ].map(
    (slug) =>
      ({
        slug,
        id: slug,
        exits:
          slug === "reserve"
            ? [
                {
                  name: "Exit to Woods",
                  position: { x: 36, z: -222 },
                  faction: "pmc",
                },
              ]
            : [],
      }) as Area,
  ),
};
const c = withSeasonTasks(base);
const find = (name: string) => c.tasks.find((t) => t.en.startsWith(name))!;
const first = c.tasks.find(unlocksRef)!;
const second = find("Easy Money - Part 2");

test("Skier unlocks the season Ref line with one poster, not one per possible location", () => {
  for (const season of [undefined, "older"]) {
    const raw = { ...base, season };
    assert.equal(withSeasonTasks(raw), raw);
  }
  assert.equal(first.trader, skier);
  assert.equal(first.xp, 3000);
  assert.equal(first.min, 10);
  assert.equal(c.tasks.filter((t) => t.trader === ref).length, 9);
  assert.equal(c.tasks.filter((t) => t.en.endsWith("[Season PvP]")).length, 13);
  assert.ok(
    c.tasks.every((t) =>
      t.req.every((r) => c.tasks.some((a) => a.id === r.task)),
    ),
  );
  assert.equal(withSeasonTasks(c).tasks.length, c.tasks.length);
  const p = fresh();
  p.level = 18;
  p.ll[skier] = 1;
  assert.equal(gate(first, p, c).state, "locked");
  p.ll[skier] = 2;
  assert.equal(gate(first, p, c).state, "check");
  const goals = here(first, p, "customs");
  assert.equal(goals.length, 1);
  assert.equal(goals[0].points.length, 5);
  assert.equal(pack([{ task: first, goals }], p, "customs").goods[0][1].n, 1);
  assert.equal(gate(second, mark(p, first.id, "active"), c).state, "locked");
  assert.equal(gate(second, mark(p, first.id, "complete"), c).state, "check");
  assert.deepEqual(
    second.objectives.map((o) => [o.fir, o.count]),
    [
      [true, 5],
      [true, 5],
    ],
  );
  const source = mark(fresh(), "66058cb22cee99303f1ba067", "complete");
  assert.equal(seasonCopy(c, source, p).missing, 1);
});

test("Ref season-specific counters, TNT and alternative handovers", () => {
  const p = fresh();
  const tnt = find("Create a Distraction - Part 1");
  p.progress[uid(tnt, tnt.objectives[0])] = 1;
  for (const map of ["ground-zero", "ground-zero-21"]) {
    const goals = here(tnt, p, map);
    assert.equal(pack([{ task: tnt, goals }], p, map).goods[0][1].n, 2);
  }
  assert.equal(
    here(find("Against the Conscience - Part 2"), p, "customs")[0].count,
    20,
  );
  assert.equal(find("Postponed Reward").objectives[0].count, 5);
  const choice = find("Decisions, Decisions"),
    fence = find("Between Two Fires"),
    gift = find("Surprise Gift");
  const open = mark(p, fence.id, "active");
  assert.equal(gate(choice, open, c).state, "check");
  assert.equal(
    gate(choice, mark(open, gift.id, "complete"), c).state,
    "locked",
  );
  assert.equal(gate(fence, mark(p, choice.id, "complete"), c).state, "locked");
});

test("published Ref goals supersede previews, and Provide Viewership follows acceptance of part 2", () => {
  const official = {
    ...second,
    id: "published",
    en: "Easy Money – Part 2",
    xp: 4500,
    announced: undefined,
  };
  const view = {
    ...second,
    id: "v",
    en: "Provide Viewership",
    announced: undefined,
    req: [],
    unknown: [],
  };
  const current = withSeasonTasks({ ...base, tasks: [official, view] });
  assert.ok(!current.tasks.some((t) => t.id === partTwo));
  assert.equal(current.tasks.find((t) => t.id === official.id)?.xp, 4500);
  const p = seasonProgress(current, mark(fresh(), partTwo, "active"));
  assert.equal(p.status.published, "active");
  const link = current.tasks.find((t) => t.id === "v")!;
  assert.deepEqual(link.req, [
    { task: "published", status: ["active", "complete"] },
  ]);
  assert.deepEqual(view.req, []);
  const provided = {
    ...view,
    req: first.req.concat({ task: "other", status: ["complete"] }),
  };
  assert.deepEqual(
    withSeasonTasks({ ...base, tasks: [provided] }).tasks.find(
      (t) => t.id === "v",
    )!.req,
    provided.req,
  );
});

test("In and Out packs two alternative key groups and routes to the Reserve extract", () => {
  const t = find("[UNTAR Control] In and Out");
  assert.equal(t.trader, skier);
  const p = fresh();
  const goals = here(t, p, "reserve");
  assert.deepEqual(
    goals.map((g) => g.type),
    ["plantItem", "plantItem", "extract"],
  );
  assert.deepEqual(goals[2].points, [{ map: "reserve", x: 36, z: -222 }]);
  assert.deepEqual(
    pack([{ task: t, goals }], p, "reserve").goods.map(([, v]) => [
      v.n,
      v.ids.length,
    ]),
    [
      [1, 2],
      [1, 2],
    ],
  );
  assert.equal(here(t, p, "woods").length, 0);
  assert.equal(find("Decapitate the Hydra").objectives[0].count, 3);
});
