import test from "node:test";
import assert from "node:assert/strict";
import type L from "leaflet";
import { floorTiles } from "../src/tiles";
import { floors } from "../src/floors";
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
