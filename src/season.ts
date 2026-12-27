import {
  mark,
  type Catalog,
  type Objective,
  type Profile,
  type Task,
} from "./model";

export const untarSeason = "6ae4930d8814ccf1cd045e5b";
export const winterNews =
  "https://store.steampowered.com/news/app/3932890/view/759583093144161428";
const peacekeeper = "5935c25fb3acc3127c3d8cd9";
const series = /\[(?:winter drops 2027|untar control)\]/gi;

// Reported launch-week objectives. Keep these out of the cached API response.
// https://outputlag.com/guides/tarkov-untar-control-tasks/
type EarlyTask = {
  id: string;
  name: string;
  requires?: string;
  xp?: number;
  location?: string | null;
  note: string;
  objectives?: Objective[];
  unknownTrader?: boolean;
};
function earlyTasks(c: Catalog): EarlyTask[] {
  const idFor = (slug: string) => c.maps.find((m) => m.slug === slug)?.id;
  function goal(
    id: string,
    type: string,
    text: string,
    areas: string[],
    count: number,
    need?: string,
  ): Objective {
    return {
      id,
      type,
      text,
      en: text,
      count,
      need,
      optional: false,
      maps: areas.map(idFor).filter((id): id is string => !!id),
      points: [],
      items: [],
      fir: false,
      keys: [],
      weapons: [],
      wear: [],
      mods: [],
      avoid: [],
      hours: [],
    };
  }
  const stash = (id: string, slug: string, text: string) =>
    goal(
      id,
      "plantItem",
      text,
      [slug],
      1,
      "電子部品または電池類（例：配線、単3電池）",
    );
  const peace = goal(
    "scavs",
    "shoot",
    "対象7マップでScavを合計5人倒す。国連兵への攻撃禁止",
    [
      "ground-zero",
      "ground-zero-21",
      "interchange",
      "streets-of-tarkov",
      "customs",
      "woods",
      "shoreline",
      "lighthouse",
    ],
    5,
    "UNTAR radio を特殊スロットに装備推奨",
  );
  const later = [
    ["hydra", "Decapitate the Hydra", "弾薬ケース", "15"],
    ["radio", "Radio Silence", "医療品ケース", "20"],
    ["crisis", "Crisis of Confidence", "プレートケース", "25"],
    ["tribunal", "Field Tribunal", "マガジンケース", "30"],
    ["damage", "Damage Control", "マガジンケース", "30"],
  ];
  return [
    {
      id: "untar-peace",
      name: "Peace Begins with Me",
      xp: 8000,
      location: null,
      objectives: peace.maps.length ? [peace] : [],
      note: "対象は Ground Zero、Interchange、Streets、Customs、Woods、Shoreline、Lighthouse。国連兵を攻撃すると失敗する可能性があります。",
    },
    {
      id: "untar-cable",
      name: "Lay the Cable",
      requires: "untar-peace",
      xp: 13000,
      location: null,
      note: "国連兵への攻撃を避け、各地点に対象品を1個ずつ設置。各マップ2個、合計4個が必要です。",
      objectives: [
        stash(
          "shack",
          "customs",
          "Customs · 新ガス付近の国連監視所で、小屋の棚の横に設置",
        ),
        stash(
          "cabin",
          "customs",
          "Customs · UN Checkpoint（旧Crossroads）の詰所の緑の机付近に設置",
        ),
        stash(
          "camp",
          "interchange",
          "Interchange · ULTRA南側の国連キャンプで、テント裏の白い作業台に設置",
        ),
        stash(
          "truck",
          "interchange",
          "Interchange · Customsへの移動地点にあるウラルトラック脇に設置",
        ),
      ].filter((o) => o.maps.length),
    },
    {
      id: "untar-rerouting",
      name: "Rerouting…",
      location: idFor("woods"),
      requires: "untar-cable",
      xp: 14000,
      note: "Woods北部の放棄された国連検問所付近で、車両2台の部隊を捜索。国連兵を攻撃しないよう注意してください。",
      objectives: idFor("woods")
        ? [
            goal(
              "intel",
              "findQuestItem",
              "国連機動部隊の報告書を回収して生還する",
              ["woods"],
              1,
            ),
            goal(
              "handover",
              "giveQuestItem",
              "報告書をPeacekeeperに渡す",
              [],
              1,
            ),
            goal(
              "targets",
              "shoot",
              "Woodsで任意の敵を10人倒す",
              ["woods"],
              10,
            ),
          ]
        : [],
    },
    {
      id: "untar-market",
      name: "Reshaping the Market",
      location: null,
      note: "フリーマーケット解放のための全体タスク。遠征用燃料タンクと金属製燃料タンクを全プレイヤーで納品します。全体の必要数や達成状況はゲーム内で確認してください。",
    },
    {
      id: "untar-elements",
      name: "Undesirable Elements",
      requires: "untar-peace",
      note: "WINTER DROPS 2027 の開始タスクです。",
    },
    ...later.map(([id, name, reward, level]) => ({
      id: "untar-" + id,
      name,
      unknownTrader: true,
      note:
        "シーズン報酬画面で名前が確認されたタスクです。UNTAR " +
        reward +
        "の購入条件は Lv." +
        level +
        " と" +
        (level === "30"
          ? " Field Tribunal または Damage Control"
          : "このタスク") +
        "の完了です。受注レベルは未確認です。",
    })),
  ];
}
function canonical(name: string) {
  return name
    .replace(series, "")
    .trim()
    .toLowerCase()
    .replace(/[.…]+$/, "");
}
export function withSeasonTasks(c: Catalog): Catalog {
  if (c.season !== untarSeason || !c.traders[peacekeeper]) return c;
  const tasks = c.tasks.map((t) =>
    !t.story && t.en.match(series) ? { ...t, seasonal: true } : t,
  );
  const extra: Task[] = [];
  const resolved = new Map<string, string>();
  for (const entry of earlyTasks(c)) {
    const { id, name, requires, note, unknownTrader } = entry;
    const index = tasks.findIndex(
      (t) =>
        !t.story &&
        (unknownTrader || t.trader === peacekeeper) &&
        canonical(t.en) === canonical(name),
    );
    if (index >= 0) {
      tasks[index] = { ...tasks[index], seasonal: true, previousId: id };
      resolved.set(id, tasks[index].id);
      continue;
    }
    const prerequisite = requires && resolved.get(requires);
    resolved.set(id, id);
    extra.push({
      id,
      name,
      en: name,
      trader: unknownTrader ? "unconfirmed" : peacekeeper,
      seasonal: true,
      announced: true,
      note,
      location: entry.location,
      story: false,
      xp: entry.xp ?? 0,
      wiki: "",
      kappa: false,
      min: 0,
      faction: "Any",
      req: prerequisite ? [{ task: prerequisite, status: ["complete"] }] : [],
      traderReq: [],
      delay: 0,
      prestige: 0,
      excludes: [],
      objectives: entry.objectives ?? [],
      keys: [],
      unknown: [
        id === "untar-elements"
          ? "Twitch連携・対象配信の15分視聴後、Peacekeeperで受注を確認"
          : "受注条件はゲーム内で確認",
      ],
    });
  }
  const traders = extra.some((t) => t.trader === "unconfirmed")
    ? { ...c.traders, unconfirmed: "依頼主未確認" }
    : c.traders;
  return { ...c, traders, tasks: [...extra, ...tasks] };
}

export function seasonProgress(c: Catalog | undefined, profile: Profile) {
  if (c?.season !== untarSeason) return profile;
  let p = profile;
  for (const { id, previousId, objectives } of c.tasks) {
    if (!previousId || previousId === id) continue;
    if (p.chosen?.includes(previousId))
      p = { ...p, chosen: p.chosen.map((k) => (k === previousId ? id : k)) };
    // A single aggregate kill counter can be mapped without guessing which
    // of several placement zones corresponds to a published objective.
    if (previousId === "untar-peace") {
      const goals = objectives.filter(
        (o) => o.type === "shoot" && o.count === 5,
      );
      const from = previousId + "/scavs";
      if (goals.length === 1 && p.progress[from] !== undefined) {
        const to = id + "/" + goals[0].id;
        const progress = { ...p.progress };
        progress[to] ??= Math.min(progress[from], goals[0].count);
        delete progress[from];
        p = { ...p, progress };
      }
    }
    if (!p.status[previousId]) continue;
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
