import { tileGrid, validTilePath } from "./tiles";
import type { Geometry, Point } from "./model";

type Layer = NonNullable<Geometry["layers"]>[number];
export type Floor = { id: string; label: string; svg?: string; layer?: Layer };
const below: Record<string, string> = {
  Underground: "地下",
  Technical: "地下",
  Garage: "車庫",
  Bunkers: "地下壕",
  Tunnels: "地下道",
};

// The same height can mean different floors in two buildings on the same map.
// Work in game coordinates before applying the map's display rotation.
export function floors(g?: Geometry, mapSlug?: string): Floor[] {
  if (!g || (!g.svgPath && !tileGrid(g))) return [];
  const upper: Floor[] = [],
    lower: Floor[] = [];
  for (const layer of g.layers ?? []) {
    if (typeof layer.name !== "string") continue;
    const n =
      layer.name === "Second Level"
        ? "2"
        : layer.name.match(/^(\d+)(?:(?:nd|rd|th) Floor|F)$/i)?.[1];
    const basement = Object.hasOwn(below, layer.name);
    if (
      !layer.svgLayer &&
      !(basement && validTilePath(layer.tilePath)) &&
      !(n && Array.isArray(layer.extents) && layer.extents.length)
    )
      continue;
    const label = n ? n + "F" : basement ? below[layer.name] : layer.name;
    const floor: Floor = { id: layer.name, label, svg: layer.svgLayer, layer };
    // Streets normally starts 2F at y=10. The REA door is at y=7.91,
    // alongside the document spawns above the agency's ground-floor visit.
    if (mapSlug === "streets-of-tarkov" && label === "2F") {
      floor.layer = {
        ...layer,
        extents: [
          ...(Array.isArray(layer.extents) ? layer.extents : []),
          {
            height: [7, 9],
            bounds: [
              [
                [-67, 453],
                [-41, 461],
              ],
            ],
          },
        ],
      };
    }
    if (basement) lower.push(floor);
    else upper.push(floor);
  }
  if (!upper.length && !lower.length) return [];
  return [
    ...upper.reverse(),
    { id: "ground", label: upper.length ? "1F" : "地上" },
    ...lower,
  ];
}

function inRange(n: number, a: number, b: number) {
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    n >= Math.min(a, b) &&
    n <= Math.max(a, b)
  );
}

export function locateFloor(levels: Floor[], p: Point): Floor | undefined {
  const y = p.y;
  if (y == null || !Number.isFinite(y)) return;
  let match: Floor | undefined;
  let hasRegion = false,
    groundPossible = true;
  for (const f of levels) {
    const extents = f.layer?.extents;
    if (!Array.isArray(extents)) continue;
    for (const extent of extents) {
      if (!Array.isArray(extent?.height)) continue;
      const [lo, hi] = extent.height;
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo >= hi) continue;
      const limits = extent.bounds;
      if (
        limits != null &&
        (!Array.isArray(limits) ||
          !limits.some(
            (box) =>
              Array.isArray(box?.[0]) &&
              Array.isArray(box[1]) &&
              inRange(p.x, box[0][0], box[1][0]) &&
              inRange(p.z, box[0][1], box[1][1]),
          ))
      )
        continue;
      hasRegion = true;
      if (y >= lo && y < hi) {
        // Overlapping height bands are ambiguous. Keep that pin on every floor.
        if (match && match !== f) return;
        match = f;
      }
      if (Object.hasOwn(below, f.id) ? y < hi : y >= lo) groundPossible = false;
    }
  }
  return (
    match ??
    (hasRegion && groundPossible
      ? levels.find((f) => f.id === "ground")
      : undefined)
  );
}

// Use route numbers so the drawer and individual links never change on zoom.
// Every pair must be close, so a chain of small gaps cannot hide a distant room.
type Candidate = Point & {
  taskId: string;
  goalId: string;
  pickup: boolean;
  level?: string;
};
export function nearbyCandidates(points: Candidate[]) {
  const groups: number[][] = [];
  points.forEach((p, i) => {
    const group = groups.find((numbers) =>
      numbers.every((n) => {
        const q = points[n - 1];
        return (
          p.taskId === q.taskId &&
          (p.goalId === q.goalId || (p.pickup && q.pickup)) &&
          p.level === q.level &&
          (p.y === q.y ||
            (p.y != null && q.y != null && Math.abs(p.y - q.y) < 2)) &&
          Math.hypot(p.x - q.x, p.z - q.z) <= 12
        );
      }),
    );
    if (group) group.push(i + 1);
    else groups.push([i + 1]);
  });
  return groups.filter((g) => g.length > 1);
}

// Offsets are in screen pixels. The route and anchor dots stay at the real coordinates.
type Pixel = { x: number; y: number };
type Extents = { left: number; right: number; top: number; bottom: number };
export type MarkerVisibility = (position: Pixel, box: Extents) => boolean;
export function spread(
  points: Pixel[],
  gap: number,
  exits: Pixel[] = [],
  badge = 0,
  layout?: {
    markers: { group: boolean; floor: boolean }[];
    exitRadius: number;
    visible?: MarkerVisibility;
  },
) {
  const placed: Pixel[] = [];
  const half = gap / 2,
    overhang = Math.ceil(gap * 0.3);
  const boxes = points.map((_, i) => {
    const { group = false, floor = true } = layout?.markers[i] ?? {};
    return {
      left: half,
      right: half + (group ? overhang : 0),
      top: half + (group ? overhang : 0),
      bottom: half + (floor ? badge : 0),
    };
  });
  const radius = layout?.exitRadius;
  for (const [index, origin] of points.entries()) {
    const box = boxes[index];
    // A group count extends above/right, a floor label extends down. Only
    // reserve that space next to the particular goal that needs it.
    const free = (p: Pixel) =>
      exits.every((q) =>
        radius === undefined
          ? Math.abs(p.x - q.x) >= 35 || Math.abs(p.y - q.y) >= 33 + badge
          : p.x + box.right <= q.x - radius ||
            q.x + radius <= p.x - box.left ||
            p.y + box.bottom <= q.y - radius ||
            q.y + radius <= p.y - box.top,
      ) &&
      placed.every(
        (q, i) =>
          p.x + box.right <= q.x - boxes[i].left ||
          q.x + boxes[i].right <= p.x - box.left ||
          p.y + box.bottom <= q.y - boxes[i].top ||
          q.y + boxes[i].bottom <= p.y - box.top,
      );
    function findPosition() {
      const visible = layout?.visible;
      let nearest: Pixel | undefined;
      for (let ring = 0; ; ring++) {
        // A crowded overview may have no usable space. Don't let a number
        // migrate across the entire map in search of an on-screen spot.
        if (ring > 24 && nearest) return nearest;
        const steps = ring ? 16 : 1;
        for (let i = 0; i < steps; i++) {
          const angle = (i * 2 * Math.PI) / steps;
          const point = ring
            ? {
                x: origin.x + Math.round(Math.cos(angle) * 5 * ring),
                y: origin.y + Math.round(Math.sin(angle) * 5 * ring),
              }
            : origin;
          if (!free(point)) continue;
          if (!visible || visible(point, box)) return point;
          nearest ??= point;
        }
      }
    }
    placed.push(findPosition());
  }
  return placed;
}
