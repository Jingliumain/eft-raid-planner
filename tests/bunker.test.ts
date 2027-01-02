import test from "node:test";
import assert from "node:assert/strict";
import {
  bunkerExit,
  bunkerFloors,
  bunkerLocks,
  bunkerSize,
  usesBunkerPlan,
} from "../src/bunker";
import type { Area, Entry } from "../src/model";
import { routePins } from "../src/route";

const area: Area = {
  name: "End of the Line",
  slug: "end-of-the-line",
  id: "eotl",
  wiki: "",
  min: 0,
  max: 0,
  exits: [],
  locks: [
    { key: "6b0cdddbc894c2293f00fe40", position: { x: 0, z: 0 } },
    { key: "unknown", position: { x: 11, z: 12 } },
  ],
};
test("EOTL diagram displays only identified features inside their floor boxes", () => {
  assert.equal(bunkerFloors.length, 7);
  for (const {
    box: [left, top, right, bottom],
  } of bunkerFloors) {
    assert.ok(
      left >= 0 &&
        top >= 0 &&
        right <= bunkerSize.width &&
        bottom <= bunkerSize.height,
    );
  }
  for (const [name, floor] of [
    ["Flooded Basement", 0],
    ["Povodyr's Path", 6],
  ] as const) {
    const mark = bunkerExit(name)!;
    assert.equal(mark.floor, String(floor));
    const [left, top, right, bottom] = bunkerFloors[floor].box;
    assert.ok(
      mark.position.x >= left &&
        mark.position.x <= right &&
        -mark.position.z >= top &&
        -mark.position.z <= bottom,
    );
  }
  assert.equal(bunkerExit("unknown"), undefined);
  assert.equal(bunkerLocks(area).length, 1);
  assert.equal(area.locks[0].position.x, 0);
});
test("Game coordinates are reserved for georeferenced backgrounds", () => {
  const entry = {
    task: { id: "a", name: "test" },
    goals: [
      { id: "b", text: "test", points: [{ map: area.id, x: 14, z: 11 }] },
    ],
  } as Entry;
  assert.equal(usesBunkerPlan(area), true);
  assert.deepEqual(routePins([entry], area), []);
  const updated = {
    ...area,
    geometry: { bounds: [], coordinateRotation: 0, svgPath: "map.svg" },
  };
  assert.equal(usesBunkerPlan(updated), false);
  assert.equal(routePins([entry], updated).length, 1);
});
