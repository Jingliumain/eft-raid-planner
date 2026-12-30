import test from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../src/data";
import { fresh, mark, plans } from "../src/model";
import { routePins } from "../src/route";
import { matchesQuery, searchText } from "../src/search";
import { files, geometry, story } from "./fixtures";

const sample = () => {
  const c = normalize(files, "regular", geometry, story);
  const profile = c.tasks
    .filter((t) => !t.story)
    .reduce((profile, t) => mark(profile, t.id, "active"), fresh());
  return plans(c, profile)[0];
};

test("home, plan and map use the same pin order and floor labels", () => {
  const { map, entries } = sample();
  const before = structuredClone(entries);
  const pins = routePins(entries, map);
  assert.deepEqual(
    pins.map((p) => [p.index, p.taskId, p.goalId, p.level, p.x, p.z, p.pickup]),
    [
      [0, "sample0", "obj0", "2F", 20, 25, false],
      [1, "sample1", "obj1", "ground", 44, 43, false],
      [2, "sample2", "obj2", "2F", 68, 61, false],
      [2, "sample2", "documents", "2F", 75, 64, true],
      [2, "sample2", "documents", "2F", 76, 65, true],
      [2, "sample2", "documents", "2F", 75, 66, true],
    ],
  );
  assert.deepEqual(entries, before);
  assert.deepEqual(
    routePins([entries[1]], map).map((p) => [p.taskId, p.index]),
    [["sample1", 0]],
  );
  assert.equal(routePins([], map).length, 0);
});

test("only identical pins on the same objective are merged", () => {
  const { map, entries } = sample();
  const row = entries[0],
    [one, two] = row.goals,
    pin = two.points[0];
  one.points.push({ ...pin });
  two.points.push(
    { ...pin },
    { ...pin, map: "other" },
    { ...pin, x: NaN },
    { ...pin, y: 1 },
  );
  assert.deepEqual(
    routePins([row], map).map((p) => [p.goalId, p.level]),
    [
      ["second", "2F"],
      ["obj0", "2F"],
      ["obj0", "ground"],
    ],
  );
});

test("nearest next pin is chosen from the remaining goals, with stable ties", () => {
  const { map, entries } = sample();
  const goal = entries[0].goals[1];
  const point = goal.points[0];
  goal.points = [0, 91, 15, 12, 89, 20].map((x) => ({ ...point, x }));
  assert.deepEqual(
    routePins([entries[0]], map).map((p) => p.x),
    [0, 12, 15, 20, 89, 91],
  );
});

test("Japanese search accepts full-width numbers, kana, punctuation, aliases and multiple terms", () => {
  assert.equal(searchText(" ＯＰ－ＳＫＳ "), "opsks");
  assert(matchesQuery("OP-SKS のマガジン", "ｶﾞｼﾞﾝ　OP SKS"));
  assert(matchesQuery("Customs 寮206号室の鍵", "２０６　鍵"));
  assert(matchesQuery("Tigr Safari · MS2000", "ms-2000 tigr"));
  assert(!matchesQuery("Dorm 206 key", "Dorm 114"));
  assert(!matchesQuery("Chemical - Part 2", "Chemical 3"));
  assert(matchesQuery("x", "  "));
});
