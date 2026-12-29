import type { Geometry, Point } from "./model";

type Layer = NonNullable<Geometry["layers"]>[number];
export type Floor = { id: string; label: string; svg?: string; layer?: Layer };
const below: Record<string, string> = {
  Underground: "地下",
  Garage: "車庫",
  Bunkers: "地下壕",
  Tunnels: "地下道",
};

// The same height can mean different floors in two buildings on the same map.
// Work in game coordinates before applying the map's display rotation.
export function floors(g?: Geometry, mapSlug?: string): Floor[] {
  if (!g?.svgPath) return [];
  const upper: Floor[] = [],
    lower: Floor[] = [];
  for (const layer of g.layers ?? []) {
    if (typeof layer.name !== "string") continue;
    const n = layer.name.match(/^(\d+)(?:(?:nd|rd|th) Floor|F)$/i)?.[1];
    const basement = Object.hasOwn(below, layer.name);
    if (
      !layer.svgLayer &&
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
export function spread(
  points: Pixel[],
  gap: number,
  exits: Pixel[] = [],
  badge = 0,
) {
  const placed: Pixel[] = [];
  for (const origin of points) {
    let dest = origin;
    const free = (p: Pixel) =>
      exits.every(
        (q) => Math.abs(p.x - q.x) >= 35 || Math.abs(p.y - q.y) >= 33 + badge,
      ) &&
      placed.every(
        (q) => Math.abs(p.x - q.x) >= gap || Math.abs(p.y - q.y) >= gap + badge,
      );
    for (let ring = 1; !free(dest); ring++) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const angle = (i * 2 * Math.PI) / steps;
        dest = {
          x: origin.x + Math.round(Math.cos(angle) * 5 * ring),
          y: origin.y + Math.round(Math.sin(angle) * 5 * ring),
        };
        if (free(dest)) break;
      }
    }
    placed.push(dest);
  }
  return placed;
}
