import test from "node:test";
import assert from "node:assert/strict";
import { floors, locateFloor, nearbyCandidates, spread } from "../src/floors";
import type { Geometry } from "../src/model";
const g: Geometry = {
  svgPath: "example.svg",
  bounds: [
    [0, 0],
    [99, 99],
  ],
  coordinateRotation: 180,
  layers: [
    {
      name: "2nd Floor",
      svgLayer: "Upper",
      extents: [
        {
          height: [3, 6],
          bounds: [
            [
              [22, 11],
              [11, 22],
            ],
          ],
        },
      ],
    },
    {
      name: "3rd Floor",
      svgLayer: "Top",
      extents: [
        {
          height: [6, 10],
          bounds: [
            [
              [11, 22],
              [22, 11],
            ],
          ],
        },
      ],
    },
    {
      name: "4th Floor",
      extents: [
        {
          height: [10, 15],
          bounds: [
            [
              [22, 22],
              [11, 11],
            ],
          ],
        },
      ],
    },
    {
      name: "Underground",
      svgLayer: "Lower",
      extents: [
        {
          height: [-20, 0],
          bounds: [
            [
              [11, 11],
              [22, 22],
            ],
          ],
        },
      ],
    },
  ],
};
test("only nearby candidates of the same task, objective and floor share a pin by default", () => {
  const point = {
    taskId: "cpsu",
    goalId: "record",
    pickup: true,
    x: 245,
    y: -0.3,
    z: 58,
    level: "ground",
  };
  const pins = [
    point,
    { ...point, x: 249, z: 57.8 },
    { ...point, goalId: "office", pickup: false },
    { ...point, x: 247, z: 51, y: -0.5 },
    { ...point, x: 246, z: 55 },
    { ...point, taskId: "another" },
    { ...point, level: "2F" },
    { ...point, y: 3.1 },
    { ...point, x: 270 },
    { ...point, x: 271 },
  ];
  assert.deepEqual(nearbyCandidates(pins), [
    [1, 2, 4, 5],
    [9, 10],
  ]);
  assert.deepEqual(
    nearbyCandidates([0, 10, 20].map((x) => ({ ...point, x }))),
    [[1, 2]],
  );
  assert.deepEqual(nearbyCandidates([]), []);
});
test("nearby pickups share a task pin even for separate items, visits and other tasks stay separate", () => {
  const item = {
    taskId: "chemical",
    goalId: "evidence",
    pickup: true,
    x: 194,
    y: 3.7,
    z: 171,
    level: "2F",
  };
  assert.deepEqual(
    nearbyCandidates([
      item,
      { ...item, taskId: "other" },
      { ...item, goalId: "visit", pickup: false },
      { ...item, goalId: "info", x: 195, y: 4.4, z: 173 },
      { ...item, goalId: "folder", taskId: "other", x: 195 },
      { ...item, goalId: "upstairs", level: "3F" },
      { ...item, goalId: "far", z: 201 },
    ]),
    [
      [1, 4],
      [2, 5],
    ],
  );
});
test("classify the same coordinates by building, altitude and reversed extent corners", () => {
  const levels = floors(g);
  assert.deepEqual(
    levels.map((l) => l.label),
    ["4F", "3F", "2F", "1F", "地下"],
  );
  const label = (y?: number, x = 13) =>
    locateFloor(levels, { x, z: 20, y })?.label;
  assert.equal(label(-2), "地下");
  assert.equal(label(1.5), "1F");
  assert.equal(label(3), "2F");
  assert.equal(label(6), "3F");
  assert.equal(label(12), "4F");
  assert.equal(label(6, 29), undefined);
  assert.equal(label(), undefined);
  assert.equal(label(32), undefined);
  assert.deepEqual(floors(undefined), []);
});
test("Streets: the REA door and known document pins are upstairs, the agency visit is downstairs", () => {
  const geometry = {
    ...g,
    layers: [
      {
        name: "2nd Floor",
        svgLayer: "Second_Floor",
        extents: [{ height: [10, 15] }],
      },
    ],
  };
  const levels = floors(geometry, "streets-of-tarkov");
  const door = { x: -62.38, y: 7.91, z: 460.34 };
  for (const point of [
    door,
    { x: -66.813, y: 7.97, z: 459.45 },
    { x: -41.54, y: 8.56, z: 455.15 },
    { x: -66.81, y: 7.44, z: 453.45 },
  ])
    assert.equal(locateFloor(levels, point)?.label, "2F");
  assert.equal(
    locateFloor(levels, { x: -58.32, y: 3.58, z: 457.86 })?.label,
    "1F",
  );
  assert.equal(locateFloor(levels, { ...door, x: 0 })?.label, "1F");
  assert.equal(locateFloor(floors(geometry, "customs"), door)?.label, "1F");
});
test("unknown heights and overlapping floors do not assign a misleading floor", () => {
  const layers = floors({
    ...g,
    layers: [
      {
        name: "2nd Floor",
        svgLayer: "First_Floor",
        extents: [{ height: [3, 7] }],
      },
      {
        name: "3rd Floor",
        svgLayer: "Second_Floor",
        extents: [{ height: [6, 9] }],
      },
    ],
  });
  assert.equal(locateFloor(layers, { x: 1, z: 2, y: 6.2 }), undefined);
  assert.equal(locateFloor(layers, { x: 1, z: 2, y: 4 })?.label, "2F");
  assert.equal(locateFloor(layers, { x: 1, z: 2, y: NaN }), undefined);
});
test("separate coincident markers in screen pixels without moving distant markers", () => {
  const group = Array.from({ length: 10 }, (_, i) => ({
    x: 30 + (i % 2),
    y: 50,
  }));
  const far = { x: 500, y: 500 };
  const pins = spread([...group, far], 42);
  assert.equal(pins.at(-1), far);
  for (const [i, p] of pins.entries())
    for (const q of pins.slice(i + 1))
      assert(Math.hypot(q.x - p.x, q.y - p.y) >= 42);
});

test("numbers and floor badges stay separate, including coincident targets", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: 1 },
    { x: 0, y: 0 },
  ];
  const pins = spread(points, 31, [], 16);
  assert.equal(pins.length, points.length);
  for (const [i, p] of pins.entries())
    for (const q of pins.slice(i + 1))
      assert(Math.abs(p.x - q.x) >= 31 || Math.abs(p.y - q.y) >= 47);
  const pair = spread(
    [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
    ],
    37,
  );
  assert(pair[1].x <= 40);
});

test("make room for exit signs without shifting the exit point", () => {
  const exit = { x: 100, y: 120 };
  const free = { x: 20, y: 40 };
  const [goal, other] = spread([{ ...exit }, free], 37, [exit]);
  assert.deepEqual(exit, { x: 100, y: 120 });
  assert(Math.abs(goal.x - exit.x) >= 35 || Math.abs(goal.y - exit.y) >= 33);
  assert.deepEqual(other, free);
});

test("overview keeps numbered markers away from the map edges and controls", () => {
  const origins = [
    { x: 5, y: 30 },
    { x: 10, y: 32 },
    { x: 115, y: 145 },
  ];
  const usable = ({ x, y }: { x: number; y: number }) =>
    x >= 20 && x <= 138 && y >= 26 && y <= 105;
  const layout = { markers: [], exitRadius: 17, visible: usable };
  const positions = spread(origins, 31, [], 16, layout);
  assert(positions.every(usable));
  assert.equal(positions.length, origins.length);
  // A crowded map must not loop forever if no preferred position exists.
  assert.deepEqual(
    spread(origins, 31, [], 16, { ...layout, visible: () => false }),
    spread(origins, 31, [], 16),
  );
});

test("only reserve space above groups and below individual floor labels", () => {
  const layout = {
    markers: [
      { group: false, floor: false },
      { group: true, floor: true },
      { group: false, floor: false },
    ],
    exitRadius: 12,
  };
  const group = { x: 100, y: 100 };
  const pins = spread(
    [{ x: 100, y: 69 }, group, { x: 100, y: 131 }],
    30,
    [],
    16,
    layout,
  );
  assert.deepEqual(pins[0], { x: 100, y: 69 });
  assert.notDeepEqual(pins[1], group);
  assert(pins[1].y - pins[0].y >= 39);
  assert(pins[2].y - pins[1].y >= 46 || Math.abs(pins[1].x - pins[2].x) >= 30);
  const close = spread(
    [
      { x: 0, y: 0 },
      { x: 0, y: 30 },
    ],
    30,
    [],
    16,
    { ...layout, markers: [{ group: false, floor: false }] },
  );
  assert.equal(close[1].y, 30);
});
