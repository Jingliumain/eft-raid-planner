import { mark, type Catalog, type Profile, type Task } from "./model";

export const untarSeason = "6ae4930d8814ccf1cd045e5b";
export const winterNews =
  "https://store.steampowered.com/news/app/3932890/view/759583093144161428";
const peacekeeper = "5935c25fb3acc3127c3d8cd9";
const series = /\[(?:winter drops 2027|untar control)\]/gi;
const announcements = [
  { id: "untar-peace", name: "Peace Begins with Me" },
  { id: "untar-elements", name: "Undesirable Elements" },
];

// Keep the cached API response intact. Only the two individual tasks named
// in the announcement have progress entries, not the entire quest lines.
export function withSeasonTasks(c: Catalog): Catalog {
  if (c.season !== untarSeason || !c.traders[peacekeeper]) return c;
  const tasks = c.tasks.map((t) =>
    !t.story && t.en.match(series) ? { ...t, seasonal: true } : t,
  );
  const extra: Task[] = [];
  let prerequisite = "";
  for (const { id, name } of announcements) {
    const index = tasks.findIndex(
      (t) =>
        !t.story &&
        t.trader === peacekeeper &&
        t.en.replace(series, "").trim().toLowerCase() === name.toLowerCase(),
    );
    if (index >= 0) {
      tasks[index] = { ...tasks[index], seasonal: true, previousId: id };
      prerequisite = tasks[index].id;
      continue;
    }
    extra.push({
      id,
      name,
      en: name,
      trader: peacekeeper,
      seasonal: true,
      announced: true,
      story: false,
      xp: 0,
      wiki: "",
      kappa: false,
      min: 0,
      faction: "Any",
      req: prerequisite ? [{ task: prerequisite, status: ["complete"] }] : [],
      traderReq: [],
      delay: 0,
      prestige: 0,
      excludes: [],
      objectives: [],
      keys: [],
      unknown: [
        prerequisite
          ? "Twitch連携・対象配信の15分視聴後、Peacekeeperで受注を確認"
          : "受注条件はゲーム内で確認",
      ],
    });
    prerequisite = id;
  }
  return { ...c, tasks: [...extra, ...tasks] };
}

export function seasonProgress(c: Catalog | undefined, profile: Profile) {
  if (c?.season !== untarSeason) return profile;
  let p = profile;
  for (const { id, previousId } of c.tasks) {
    if (!previousId || !p.status[previousId] || previousId === id) continue;
    if (!p.status[id])
      p = mark(p, id, p.status[previousId], p.completedAt[previousId] ?? 0);
    p = mark(p, previousId, undefined);
  }
  return p;
}

// Matched by map and current English label. Never create a second pin for
// a renamed exit, or apply one map's UN Checkpoint name to another.
const oldNames: Record<string, Record<string, string>> = {
  customs: { "UN Checkpoint": "Crossroads" },
  interchange: { "UN Checkpoint": "Emercom Checkpoint" },
  shoreline: { "UN Checkpoint": "Road to Customs" },
  lighthouse: { "UN Checkpoint North": "Northern Checkpoint" },
  woods: {
    "UN Roadblock South": "UN Roadblock",
    "UN Roadblock North": "Northern UN Roadblock",
  },
  "streets-of-tarkov": {
    "UN Expo Checkpoint": "Expo Checkpoint",
    "Cardinal Parking": "Cardinal Apartment Complex Parking",
  },
};
export function oldExitName(slug: string, name: string) {
  const names = oldNames[slug];
  return names && Object.hasOwn(names, name) ? names[name] : undefined;
}
export function restrictedExits(slug: string) {
  return (
    Object.hasOwn(oldNames, slug) ||
    slug === "ground-zero" ||
    slug === "ground-zero-21"
  );
}
