import test from "node:test";
import assert from "node:assert/strict";
import { clusters, floors, locateFloor, spread } from "../src/floors";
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

test("group nearby goals at their centre and restore all indices when zoomed in", () => {
  const points = [
    { x: 10, y: 16 },
    { x: 76, y: 100 },
    { x: 10, y: 20 },
    { x: 76, y: 100 },
  ];
  const bins = clusters(points, 38);
  assert.deepEqual(
    bins.map((b) => [b.x, b.y]),
    [
      [10, 18],
      [76, 100],
    ],
  );
  assert.deepEqual(
    bins.map((b) => b.indices.sort()),
    [
      [0, 2],
      [1, 3],
    ],
  );
  assert.deepEqual(
    clusters(points, 0).map((b) => b.indices),
    [[0], [1], [2], [3]],
  );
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
