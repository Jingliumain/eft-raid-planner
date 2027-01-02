import { tileGrid } from "./tiles";
import type { Area, Point } from "./model";

// RE3MR's v.02 plate places different floors side by side. Each unit below
// is ten source pixels. Game x/z coordinates cannot be plotted on this plate.
export const bunkerImage = "maps/re3mr-end-of-the-line-v02.png";
export const bunkerSource =
  "https://reemr.se/maps/EndofLine/re3mrEndofTheLinePNG.png";
export const bunkerSize = { width: 900, height: 506.2 };
export function usesBunkerPlan(area: Area) {
  const g = area.geometry;
  return area.slug === "end-of-the-line" && !g?.svgPath && !tileGrid(g);
}

export const bunkerFloors = [
  { label: "駅", box: [53, 69, 466, 499] },
  { label: "研究所", box: [450, 306, 695, 500] },
  { label: "居住区", box: [499, 171, 695, 312] },
  { label: "下部換気口", box: [523, 59, 696, 157] },
  { label: "医療区画", box: [738, 304, 876, 432] },
  { label: "上部換気口", box: [733, 173, 880, 273] },
  { label: "地上出口", box: [707, 54, 900, 185] },
];

// Anchor only features explicitly marked in the drawing, including the
// key symbol at the door. Never derive a pin from an unverified game height.
export function bunkerExit(
  name: string,
): { position: Point; floor: string; info: string } | undefined {
  switch (name) {
    case "Flooded Basement":
      return {
        floor: "0",
        position: { x: 413.6, z: -295.5 },
        info: "0F 駅 · K階段。A階段の管制室でポンプを作動。バックパック不可",
      };
    case "Povodyr's Path":
      return {
        floor: "6",
        position: { x: 818.5, z: -148.4 },
        info: "6F 地上出口 · I階段のはしご付近",
      };
  }
}
export function bunkerLocks(area: Area) {
  return area.locks
    .filter((l) => l.key === "6b0cdddbc894c2293f00fe40")
    .map((l) => ({ ...l, position: { x: 768, z: -117 } }));
}
