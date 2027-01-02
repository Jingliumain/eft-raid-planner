import type { Geometry } from "./model";
import type { Floor } from "./floors";
import type L from "leaflet";

export type Tile = {
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function validTilePath(path?: string): path is string {
  return (
    typeof path === "string" &&
    /^https:\/\/assets\.tarkov\.dev\/maps\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/\{z\}\/\{x\}\/\{y\}\.png$/.test(
      path,
    )
  );
}

// The Lab uses 175 CSS pixels per grid square, even though its PNGs
// are 256 pixels wide. Use the same transform for the atlas and insets.
export function tileGrid(g?: Geometry) {
  if (!g || !validTilePath(g.tilePath)) return;
  const { transform, tilePath } = g;
  const size = g.tileSize ?? 256;
  if (
    !Array.isArray(transform) ||
    transform.length !== 4 ||
    !transform.every(Number.isFinite) ||
    ![175, 256].includes(size)
  )
    return;
  const [sx, tx, sy, ty] = transform;
  if (sx <= 0 || sy <= 0) return;
  // Normalize both the tile size and projection to the PNG resolution.
  // This keeps the origin fixed and avoids fetching a finer zoom than needed.
  const ratio = 256 / size;
  return {
    sx: sx * ratio,
    tx: tx * ratio,
    sy: sy * ratio,
    ty: ty * ratio,
    size: 256,
    tilePath,
  };
}

// The tile grid uses the same rotated axes as the map. Its origin and scale
// come from the tile metadata, not from the SVG's (often different) bounds.
export function floorTiles(
  g: Geometry,
  levels: Floor[],
  frame: L.LatLngBounds,
) {
  const grid = tileGrid(g);
  if (!grid || !levels.some((l) => l.layer?.tilePath)) return;
  const { sx, tx, sy, ty, size, tilePath } = grid;
  const w = frame.getEast() - frame.getWest(),
    h = frame.getNorth() - frame.getSouth();
  const zoom = Math.max(2, Math.min(6, Math.round(Math.log2(256 / (sx * w)))));
  const scale = 2 ** zoom;
  const width = size / (sx * scale),
    height = size / (sy * scale);
  const left = frame.getWest() + tx / sx,
    top = -frame.getNorth() + ty / sy;
  const tiles = new Map<string, Tile[]>();
  for (const level of levels) {
    const template = level.layer ? level.layer.tilePath : tilePath;
    if (!validTilePath(template)) continue;
    const list: Tile[] = [];
    for (
      let x = Math.max(0, Math.floor(left / width));
      x < Math.min(scale, Math.ceil((left + w) / width));
      x++
    ) {
      for (
        let y = Math.max(0, Math.floor(top / height));
        y < Math.min(scale, Math.ceil((top + h) / height));
        y++
      ) {
        if (list.length >= 9) return;
        list.push({
          url: template
            .replace("{z}", String(zoom))
            .replace("{x}", String(x))
            .replace("{y}", String(y)),
          x: x * width - left,
          y: y * height - top,
          width,
          height,
        });
      }
    }
    if (list.length) tiles.set(level.id, list);
  }
  return tiles.has("ground") ? tiles : undefined;
}
