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
export function floors(g?: Geometry): Floor[] {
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
    const floor = { id: layer.name, label, svg: layer.svgLayer, layer };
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

// Offsets are in screen pixels. The route and anchor dots stay at the real coordinates.
type Pixel = { x: number; y: number };
export function spread(points: Pixel[], gap: number, exits: Pixel[] = []) {
  const placed: Pixel[] = [];
  for (const origin of points) {
    let dest = origin;
    const free = (p: Pixel) =>
      exits.every(
        (q) => Math.abs(p.x - q.x) >= 35 || Math.abs(p.y - q.y) >= 33,
      ) && placed.every((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= gap ** 2);
    for (let ring = 1; !free(dest); ring++) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const angle = (i * 2 * Math.PI) / steps - Math.PI / 2;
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

// Merge close centres at overview scale, keeping the original goal indices.
// Comparing centres avoids joining a whole route through a chain of neighbours.
export function clusters(points: Pixel[], radius: number) {
  const groups: { x: number; y: number; indices: number[] }[] = [];
  for (const [index, point] of points.entries()) {
    const group = { ...point, indices: [index] };
    if (radius > 0) {
      for (let i = 0; i < groups.length; i++) {
        const other = groups[i];
        if (Math.hypot(group.x - other.x, group.y - other.y) >= radius)
          continue;
        const weight =
          other.indices.length / (group.indices.length + other.indices.length);
        group.x += (other.x - group.x) * weight;
        group.y += (other.y - group.y) * weight;
        group.indices.push(...other.indices);
        groups.splice(i, 1);
        i = -1;
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => Math.min(...a.indices) - Math.min(...b.indices));
}
