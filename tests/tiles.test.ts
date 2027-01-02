import test from "node:test";
import assert from "node:assert/strict";
import type L from "leaflet";
import { floorTiles, tileGrid } from "../src/tiles";
import { floors, locateFloor } from "../src/floors";
const path = "https://assets.tarkov.dev/maps/customs/main/{z}/{x}/{y}.png";
const g = {
  bounds: [],
  coordinateRotation: 180,
  svgPath: "test.svg",
  tilePath: path,
  transform: [1, 128, 1, 128],
  layers: [
    {
      name: "2F",
      svgLayer: "Second",
      tilePath: path.replace("/main/", "/2nd/"),
    },
  ],
};
const box = {
  getEast: () => 32,
  getWest: () => -32,
  getNorth: () => 20,
  getSouth: () => -20,
} as L.LatLngBounds;
test("align tiles on both floors across grid boundaries", () => {
  const tiles = floorTiles(g, floors(g), box)!;
  const base = tiles.get("ground")!;
  assert.equal(base.length, 4);
  assert.deepEqual(base[0], {
    url: "https://assets.tarkov.dev/maps/customs/main/2/1/1.png",
    x: -32,
    y: -44,
    width: 64,
    height: 64,
  });
  assert.deepEqual(tiles.get("2F")?.[3], {
    url: "https://assets.tarkov.dev/maps/customs/2nd/2/2/2.png",
    x: 32,
    y: 20,
    width: 64,
    height: 64,
  });
});
test("skip missing transforms and unexpected remote URLs", () => {
  assert.equal(
    floorTiles({ ...g, transform: undefined }, floors(g), box),
    undefined,
  );
  assert.equal(
    floorTiles(
      { ...g, tilePath: path.replace("assets.", "other.") },
      floors(g),
      box,
    ),
    undefined,
  );
});

const labPath = "https://assets.tarkov.dev/maps/labs_v4/1st/{z}/{x}/{y}.png";
const lab = {
  tilePath: labPath,
  tileSize: 175,
  transform: [0.575, 281.2, 0.575, 193.7],
  bounds: [
    [-80, -477],
    [-287, -193],
  ],
  coordinateRotation: 270,
  layers: [
    {
      name: "Second Level",
      tilePath: labPath.replace("1st", "2nd"),
      extents: [
        {
          height: [3, 10000],
          bounds: [
            [
              [-101, -422],
              [-271, -270],
            ],
          ],
        },
      ],
    },
    {
      name: "Technical",
      tilePath: labPath.replace("1st", "technical"),
      extents: [{ height: [-10000, -0.9] }],
    },
  ],
};
test("The Lab keeps exits on the correct floor even without an SVG", () => {
  const levels = floors(lab);
  assert.deepEqual(
    levels.map((f) => f.label),
    ["2F", "1F", "地下"],
  );
  assert.equal(
    locateFloor(levels, { x: -231.46, y: 6.19, z: -457.77 })?.label,
    "1F",
  );
  assert.equal(
    locateFloor(levels, { x: -111.79, y: 5.38, z: -408.55 })?.label,
    "2F",
  );
  assert.equal(
    locateFloor(levels, { x: -282.69, y: -2.81, z: -334.73 })?.label,
    "地下",
  );
});
test("The Lab preserves its 175-unit tile grid on the main map and insets", () => {
  const grid = tileGrid(lab)!;
  const tile = ((grid.tx - 457.77 * grid.sx) * 4) / grid.size;
  assert.ok(Math.abs(tile - ((281.2 - 457.77 * 0.575) * 4) / 175) < 1e-10);
  const frame = {
    getWest: () => -380,
    getEast: () => -290,
    getNorth: () => 225,
    getSouth: () => 165,
  } as L.LatLngBounds;
  const tiles = floorTiles(lab, floors(lab), frame)!;
  assert.equal(tiles.size, 3);
  for (const [floor, layer] of [
    ["ground", "1st"],
    ["Technical", "technical"],
    ["Second Level", "2nd"],
  ]) {
    const first = tiles.get(floor)![0];
    assert.ok(first.url.includes("/labs_v4/" + layer + "/"));
    assert.equal(first.x, tiles.get("ground")![0].x);
    assert.equal(first.y, tiles.get("ground")![0].y);
  }
  assert.equal(tileGrid({ ...lab, tileSize: 0 }), undefined);
  assert.equal(
    tileGrid({ ...lab, tilePath: labPath.replace("1st", "..") }),
    undefined,
  );
  assert.equal(tileGrid({ ...lab, transform: [0, 0, 1, 1] }), undefined);
});
