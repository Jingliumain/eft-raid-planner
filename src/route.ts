import { usesBunkerPlan } from "./bunker";
import { floors, locateFloor } from "./floors";
import type { Point, Area, Entry } from "./model";

export type Pin = Point & {
  taskId: string;
  title: string;
  goal: string;
  goalId: string;
  pickup: boolean;
  index: number;
  level?: string;
};

export const colors = [
  "#ffd181",
  "#8de5ff",
  "#b5f094",
  "#c5a3ff",
  "#ff9890",
  "#ffaddd",
];

// The preview, planner, in-raid display and Leaflet all use these exact indices.
export function routePins(
  entries: Entry[],
  area: Area,
  levels = floors(area.geometry, area.slug),
) {
  const points: Pin[] = [];
  if (usesBunkerPlan(area)) return points;
  entries.forEach(({ task, goals }, index) =>
    goals.forEach((o) => {
      for (const p of o.points.filter((p) => p.map === area.id)) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
        const level = locateFloor(levels, p)?.id;
        if (
          !points.some(
            (a) =>
              a.index === index &&
              a.goalId === o.id &&
              a.x === p.x &&
              a.z === p.z &&
              a.y === p.y,
          )
        )
          points.push({
            ...p,
            taskId: task.id,
            title: task.name,
            goal: o.text,
            goalId: o.id,
            pickup: o.type === "findQuestItem" || o.type === "findItem",
            index,
            level,
          });
      }
    }),
  );
  const ordered: Pin[] = [];
  while (points.length) {
    const last = ordered.at(-1);
    if (last)
      points.sort(
        (a, b) =>
          Math.hypot(a.x - last.x, a.z - last.z) -
          Math.hypot(b.x - last.x, b.z - last.z),
      );
    ordered.push(points.shift()!);
  }
  return ordered;
}
