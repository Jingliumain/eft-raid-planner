export type Mode = "regular" | "pve" | "pvp-season";
export const modes: Record<Mode, string> = {
  regular: "通常 PvP",
  pve: "PvE",
  "pvp-season": "シーズン PvP",
};
export type State = "active" | "complete" | "failed" | "available" | "locked";
export type Rank =
  "同時進行" | "経験値" | "Kappa" | "ストーリー" | "後続解放" | "所持鍵のみ";
export const ranks: Rank[] = [
  "同時進行",
  "経験値",
  "Kappa",
  "ストーリー",
  "後続解放",
  "所持鍵のみ",
];
export type Profile = {
  level: number;
  faction: "USEC" | "BEAR";
  status: Record<string, State>;
  progress: Record<string, number>;
  completedAt: Record<string, number>;
  ll: Record<string, number>;
  rep: Record<string, number>;
  keys: string[];
  story: boolean;
  side: boolean;
  rank: Rank;
  map: string;
  chosen: string[] | null;
  packed: string[];
  setup: boolean;
  prestige: number;
};
export function fresh(): Profile {
  return {
    level: 1,
    faction: "USEC",
    status: {},
    progress: {},
    completedAt: {},
    ll: {},
    rep: {},
    keys: [],
    story: true,
    side: true,
    rank: "同時進行",
    map: "",
    chosen: null,
    packed: [],
    setup: false,
    prestige: 0,
  };
}
export type Point = { x: number; y?: number; z: number; landmark?: string };
export type Spot = Point & { map: string };
export type Objective = {
  id: string;
  text: string;
  en: string;
  type: string;
  count: number;
  optional: boolean;
  maps: string[];
  points: Spot[];
  items: string[];
  fir: boolean;
  keys: string[][];
  keyCondition?: string;
  keyHint?: { ids: string[]; why: string };
  keyRoutes?: Record<string, string[]>;
  keyItem?: boolean;
  weapons: string[];
  wear: string[][];
  mods: string[][];
  avoid: string[];
  hours: number[];
  need?: string;
  completeTask?: string;
};
export type Task = {
  // null means any location. Older offline catalogs have no location field.
  location?: string | null;
  seasonal?: boolean;
  announced?: boolean;
  note?: string;
  previousId?: string;
  id: string;
  name: string;
  en: string;
  story: boolean;
  trader: string;
  xp: number;
  wiki: string;
  kappa: boolean;
  min: number;
  faction: string;
  req: { task: string; status: State[] }[];
  traderReq: {
    trader: string;
    requirementType: string;
    compareMethod: string;
    value: number;
  }[];
  unknown: string[];
  delay: number;
  prestige: number;
  excludes: string[];
  objectives: Objective[];
  keys: { map: string; keys: string[] }[];
};
export type Item = {
  id: string;
  name: string;
  en: string;
  short: string;
  key: boolean;
  wiki: string;
  price: number;
  ammo?: {
    caliber: string;
    damage: number;
    penetrationPower: number;
    initialSpeed: number;
    recoilModifier: number;
    armorDamage: number;
    projectileCount: number;
  };
  allowed?: string[];
  offers: {
    trader: string;
    minTraderLevel: number;
    price: number;
    currency: string;
    taskUnlock?: string;
  }[];
};
export type Geometry = {
  bounds: number[][];
  coordinateRotation: number;
  svgPath?: string;
  transform?: number[];
  tilePath?: string;
  tileSize?: number;
  svgLayer?: string;
  author?: string;
  layers?: {
    name: string;
    svgLayer?: string;
    tilePath?: string;
    extents?: { height: number[]; bounds?: number[][][] }[];
  }[];
};
export type Area = {
  id: string;
  name: string;
  slug: string;
  wiki: string;
  min: number;
  max: number;
  geometry?: Geometry;
  exits: {
    name: string;
    position: Point;
    faction: string;
    transferItem?: { item: string; count: number };
  }[];
  locks: { key: string; position: Point }[];
};
export type Catalog = {
  tasks: Task[];
  maps: Area[];
  items: Record<string, Item>;
  traders: Record<string, string>;
  updated: number;
  exitVersion?: number;
  warnings: string[];
  season?: string;
  seasonName?: string;
  storyDate?: string;
};
export const taskSortLabels = {
  name: "タスク名",
  trader: "トレーダー",
  level: "必要Lv.",
  location: "場所",
};
export type TaskOrder = {
  activeFirst: boolean;
  by: keyof typeof taskSortLabels | null;
  direction: "asc" | "desc";
};
export const defaultTaskOrder: TaskOrder = {
  activeFirst: true,
  by: null,
  direction: "asc",
};

export function readTaskOrder(value?: string): TaskOrder {
  // Older versions saved just the in-game location direction.
  if (value === "asc" || value === "desc")
    return { ...defaultTaskOrder, by: "location", direction: value };
  if (!value || value === "default") return defaultTaskOrder;
  try {
    const order = JSON.parse(value);
    if (
      typeof order?.activeFirst === "boolean" &&
      (order.by === null ||
        (typeof order.by === "string" &&
          Object.hasOwn(taskSortLabels, order.by))) &&
      (order.direction === "asc" || order.direction === "desc")
    )
      return order;
  } catch {
    // A broken preference must not prevent loading the player's progress.
  }
  return defaultTaskOrder;
}

export function taskLocation(t: Task, maps: Area[]): string {
  if (t.objectives.some((o) => o.completeTask)) return "試練の完了";
  if (t.announced && t.location === undefined) return "場所未確認";
  if (t.location === null) return "任意のマップ";
  if (t.location !== undefined)
    return maps.find((m) => m.id === t.location)?.name ?? "場所未確認";

  // A cached pre-v0.2.7 task can still be sorted while offline.
  const ids = new Set(t.objectives.flatMap((o) => o.maps));
  const names = new Set(
    maps
      .filter((m) => ids.has(m.id))
      .map((m) => (m.slug === "ground-zero-21" ? "Ground Zero" : m.name)),
  );
  return names.size === 1 ? [...names][0] : "任意のマップ";
}

const taskNames = new Intl.Collator("ja", {
  numeric: true,
  sensitivity: "base",
});
export function orderTasks(
  tasks: Task[],
  { maps, traders }: Pick<Catalog, "maps" | "traders">,
  { status }: Pick<Profile, "status">,
  { activeFirst, by, direction }: TaskOrder,
) {
  const rows = tasks.map((task) => ({
    task,
    location: by === "location" ? taskLocation(task, maps) : "",
  }));
  const sign = direction === "desc" ? -1 : 1;
  // Break ties in catalog order. Unknown locations and levels stay last.
  const key = (place: string) => (place === "任意のマップ" ? "" : place);
  return rows.sort((a, b) => {
    if (activeFirst) {
      const priority =
        Number(status[b.task.id] === "active") -
        Number(status[a.task.id] === "active");
      if (priority) return priority;
    }
    if (!by) return 0;
    if (by === "name")
      return sign * taskNames.compare(a.task.name, b.task.name);
    if (by === "trader")
      return (
        sign *
        taskNames.compare(
          traders[a.task.trader] ?? a.task.trader,
          traders[b.task.trader] ?? b.task.trader,
        )
      );
    if (by === "level") {
      if (!a.task.min || !b.task.min)
        return Number(!a.task.min) - Number(!b.task.min);
      return sign * (a.task.min - b.task.min);
    }
    if (a.location === b.location) return 0;
    if (a.location === "場所未確認") return 1;
    if (b.location === "場所未確認") return -1;
    return sign * key(a.location).localeCompare(key(b.location), "en");
  });
}

export const uid = (t: Task, o: Objective) => t.id + "/" + o.id;
export const remaining = (p: Profile, t: Task, o: Objective) =>
  o.completeTask
    ? Number(p.status[o.completeTask] !== "complete")
    : Math.max(0, o.count - (p.progress[uid(t, o)] || 0));
export function validArea(p: Profile, m: Area) {
  return p.level >= m.min && p.level <= m.max;
}
export function mark(
  p: Profile,
  id: string,
  state: State | undefined,
  now = Date.now(),
) {
  const status = { ...p.status },
    completedAt = { ...p.completedAt };
  if (state) status[id] = state;
  else delete status[id];
  if (state === "complete") completedAt[id] = now;
  else delete completedAt[id];
  return { ...p, status, completedAt };
}
export function ancestors(tasks: Task[], p: Profile, ids: string[]) {
  const todo = [...ids],
    seen = new Set(ids),
    result: string[] = [];
  while (todo.length) {
    const id = todo.pop();
    const t = tasks.find((a) => a.id === id);
    if (!t) continue;
    const required = t.req
      .filter((r) => r.status.length === 1 && r.status[0] === "complete")
      .map((r) => r.task);
    // A trial is needed to finish its parent, not to accept it. Include
    // those goals only when the parent is itself a prerequisite to complete.
    if (!ids.includes(t.id))
      for (const o of t.objectives)
        if (!o.optional && o.completeTask) required.push(o.completeTask);
    for (const task of required) {
      if (
        !seen.has(task) &&
        !p.status[task] &&
        tasks.some((a) => a.id === task)
      ) {
        seen.add(task);
        todo.push(task);
        result.push(task);
      }
    }
  }
  return result;
}
// Shared with the existing cached catalog format.
export const dialogueReason = "トレーダーと会話";
export function needsDialogue(t: Task, p: Profile, c: Catalog) {
  return (
    !t.story &&
    t.unknown.includes(dialogueReason) &&
    gate(t, p, c).state === "check"
  );
}
export function gate(
  t: Task,
  p: Profile,
  c: Catalog,
  time = Date.now(),
): {
  state: State | "check";
  reasons: string[];
  computed: "locked" | "available" | "check";
} {
  const missing: string[] = [],
    unknown = [...t.unknown];
  if (
    !t.story &&
    !t.min &&
    !t.req.length &&
    !t.traderReq.length &&
    !t.unknown.length
  )
    unknown.push("レベルと前提条件の記載なし。ゲーム内で確認");
  if (p.level < t.min) missing.push("Lv." + t.min + " が必要");
  if (t.faction !== "Any" && t.faction !== p.faction)
    missing.push(t.faction + " 限定");
  if (t.prestige > p.prestige) missing.push("Prestige " + t.prestige);
  for (const id of t.excludes)
    if (p.status[id] === "complete") missing.push("別ルート完了");
  for (const r of t.req) {
    const a = c.tasks.find((x) => x.id === r.task);
    if (!a) unknown.push("前提データ未取得");
    else if (!r.status.includes(p.status[r.task]))
      missing.push(
        a.name + " を" + r.status.map((x) => labels[x] || x).join(" / "),
      );
  }
  for (const r of t.traderReq) {
    const level = r.requirementType === "level",
      v = level
        ? p.ll[r.trader]
        : r.requirementType === "reputation"
          ? p.rep[r.trader]
          : undefined;
    const label =
      (c.traders[r.trader] || "トレーダー") +
      (level ? " LL" : " 信頼度") +
      " " +
      r.compareMethod +
      " " +
      r.value;
    const n = r.value,
      ok =
        v === undefined
          ? undefined
          : (
              {
                ">=": v >= n,
                ">": v > n,
                "<=": v <= n,
                "<": v < n,
                "=": v === n,
                "==": v === n,
              } as Record<string, boolean>
            )[r.compareMethod];
    if (v === undefined || ok === undefined) unknown.push(label + "（未確認）");
    else if (!ok) missing.push(label);
  }
  if (t.delay) {
    const times = t.req.map((r) => p.completedAt[r.task]).filter(Boolean);
    if (!times.length || Math.max(...times) + t.delay * 1000 > time)
      unknown.push(
        "待機時間を確認（最大約" + Math.ceil(t.delay / 3600) + "時間）",
      );
  }
  const computed = missing.length
    ? "locked"
    : unknown.length
      ? "check"
      : "available";
  return {
    state: p.status[t.id] || computed,
    reasons: [...new Set([...missing, ...unknown])],
    computed,
  };
}
export const labels: Record<State | "check", string> = {
  active: "進行中",
  available: "受注可能",
  locked: "未解放",
  failed: "失敗",
  complete: "完了",
  check: "要確認",
};
export function visibleGoals(t: Task, p: Profile) {
  const rest = t.objectives.filter((o) => remaining(p, t, o) > 0);
  if (!t.story) return rest;
  const next = rest.find((o) => !o.optional);
  return rest.filter((o) => o === next || p.progress[uid(t, o)] !== undefined);
}
const raidTypes = [
  "shoot",
  "mark",
  "plantItem",
  "plantQuestItem",
  "findQuestItem",
  "extract",
  "useItem",
  "visit",
  "findItem",
  "story",
];
export function here(t: Task, p: Profile, m: string) {
  return visibleGoals(t, p).filter(
    (o) =>
      !o.optional &&
      raidTypes.includes(o.type) &&
      (o.maps.includes(m) ||
        (!o.maps.length && ["shoot", "extract", "useItem"].includes(o.type))),
  );
}
export type Entry = { task: Task; goals: Objective[] };
type KeyUse = { ids: string[]; kind: "解錠" | "設置" | "納品" | "場所次第" };
// Each row describes a use. Inside a row, any one key is sufficient.
export function goalKeys(o: Objective, map?: string): KeyUse[] {
  if (o.optional) return [];
  const routes = o.keyRoutes;
  const groups = routes
    ? [map ? routes[map] || [] : Object.values(routes).flat()]
    : o.keys;
  const uses: KeyUse[] = groups
    .filter((ids) => ids.length)
    .map((ids) => ({ ids, kind: o.keyCondition ? "場所次第" : "解錠" }));
  if (o.keyItem && (o.type === "plantItem" || !map))
    uses.push({ ids: o.items, kind: o.type === "plantItem" ? "設置" : "納品" });
  return uses;
}
export function haveKey(p: Profile, ids: string[]) {
  return ids.some((id) => p.keys.includes(id));
}
export function keyAccess(
  goals: Objective[],
  p: Profile,
  map: string,
): "ready" | "conditional" | "partial" | "blocked" {
  const missing = goals.map((o) =>
    goalKeys(o, map).filter((k) => !haveKey(p, k.ids)),
  );
  if (!missing.some((keys) => keys.length)) return "ready";
  if (missing.every((keys) => keys.every((k) => k.kind === "場所次第")))
    return "conditional";
  // A generic survival step or an optional key pickup alone doesn't
  // constitute a second, independently accessible objective.
  return goals.some(
    (o, i) => !o.optional && o.type !== "extract" && !missing[i].length,
  )
    ? "partial"
    : "blocked";
}
export function missingKeys(
  entries: Entry[],
  p: Profile,
  map?: string,
  scope: "required" | "conditional" = "required",
) {
  const groups = new Map<
    string,
    {
      ids: string[];
      uses: { task: Task; goal: Objective; kind: KeyUse["kind"] }[];
    }
  >();
  for (const { task, goals } of entries) {
    for (const goal of goals) {
      for (const { ids, kind } of goalKeys(goal, map)) {
        if ((kind === "場所次第") !== (scope === "conditional")) continue;
        if (haveKey(p, ids)) continue;
        const key = [...ids].sort().join("+");
        const group = groups.get(key) ?? { ids, uses: [] };
        if (!group.uses.some((u) => u.task === task && u.kind === kind))
          group.uses.push({ task, goal, kind });
        groups.set(key, group);
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.uses.length - a.uses.length);
}
export function keyShopping(c: Catalog, p: Profile) {
  const active: Entry[] = [],
    future: Entry[] = [];
  for (const task of c.tasks) {
    const status = p.status[task.id];
    if (status === "complete" || status === "failed") continue;
    if (
      status !== "active" &&
      ((task.faction !== "Any" && task.faction !== p.faction) ||
        task.excludes.some((id) => p.status[id] === "complete"))
    )
      continue;
    const current = status === "active" ? visibleGoals(task, p) : [];
    if (current.length) active.push({ task, goals: current });
    const rest = task.objectives.filter(
      (o) => remaining(p, task, o) > 0 && !current.includes(o),
    );
    if (rest.length) future.push({ task, goals: rest });
  }
  return {
    active: missingKeys(active, p),
    future: missingKeys(future, p),
    conditional: missingKeys(
      [...active, ...future],
      p,
      undefined,
      "conditional",
    ),
  };
}
// These labels are also part of the saved checklist keys. Keep the grouping
// independent of the task order and of any existing preparation checks.
const supplySections = {
  鍵: "bring",
  指定品: "bring",
  持込: "bring",
  武器: "bring",
  パーツ: "bring",
  着用: "bring",
  現地回収: "collect",
  "現地 FIR": "collect",
  時間: "conditions",
  装備禁止: "conditions",
} as const;
type SupplyKind = keyof typeof supplySections;
export type SupplySection = (typeof supplySections)[SupplyKind];

export function pack(entries: Entry[], p: Profile, map: string) {
  const goods = new Map<
    string,
    {
      kind: SupplyKind;
      ids: string[];
      n: number;
      source: string[];
      text?: string;
    }
  >();
  const conflicts = new Set<string>();
  const outfits: string[][][] = [];
  let guns: string[] | undefined,
    hours: number[] | undefined,
    avoid = new Set<string>();
  const add = (
    task: Task,
    kind: SupplyKind,
    ids: string[],
    n = 1,
    sum = false,
    text?: string,
    savedText = text,
  ) => {
    if (!ids.length && !text) return;
    const key =
      kind + "|" + [...ids].sort().join("+") + "|" + (savedText || "");
    const prev = goods.get(key);
    goods.set(key, {
      kind,
      ids,
      n: sum ? n + (prev?.n || 0) : Math.max(n, prev?.n || 0),
      source: [...new Set([...(prev?.source || []), task.name])],
      text,
    });
  };
  for (const { task: t, goals } of entries) {
    // A quest item can be found and placed on this same map (Hobby Club).
    // Only the quantity that cannot be collected here has to come from home.
    const pickups = new Map<string, number>();
    for (const o of goals) {
      if (!o.optional && o.type === "findQuestItem" && o.items.length === 1) {
        const [id] = o.items;
        pickups.set(id, (pickups.get(id) || 0) + remaining(p, t, o));
      }
    }
    for (const o of goals) {
      if (o.optional || !remaining(p, t, o)) continue;
      for (const { ids, kind } of goalKeys(o, map))
        if (kind === "解錠") add(t, "鍵", ids);
      if (o.need) add(t, "指定品", [], 1, o.type === "plantItem", o.need);
      const n = remaining(p, t, o);
      if (["plantItem", "plantQuestItem", "mark", "useItem"].includes(o.type)) {
        const [id] = o.items;
        const available =
          o.type === "plantQuestItem" && o.items.length === 1
            ? pickups.get(id) || 0
            : 0;
        if (available) pickups.set(id, Math.max(0, available - n));
        if (n > available) add(t, "持込", o.items, n - available, true);
      }
      if (o.type.startsWith("find")) {
        // Some early quests have a pickup description but no published item ID.
        add(
          t,
          o.fir ? "現地 FIR" : "現地回収",
          o.items,
          n,
          true,
          t.announced && !o.items.length ? o.text || o.en : undefined,
        );
      }
      if (o.weapons.length) {
        add(t, "武器", o.weapons);
        guns =
          guns === undefined
            ? o.weapons
            : guns.filter((g) => o.weapons.includes(g));
      }
      for (const group of o.mods) add(t, "パーツ", group);
      if (o.wear.length) {
        // These objectives explicitly require both pieces, even when the
        // catalog lists the two items as separate alternatives.
        const wear =
          (t.en === "Dandies" || t.en === "The Good Times - Part 1") &&
          o.wear.length === 2 &&
          o.wear.every((group) => group.length === 1)
            ? [o.wear.flat()]
            : o.wear;
        outfits.push(wear);
        // Keep existing checks keyed to the original catalog grouping.
        const original = o.wear.map((group) => group.join("+")).join("|");
        add(
          t,
          "着用",
          [],
          1,
          false,
          wear === o.wear ? original : wear[0].join("+"),
          original,
        );
      }
      if (o.avoid.length) {
        add(t, "装備禁止", o.avoid);
        o.avoid.forEach((id) => avoid.add(id));
      }
      if (o.hours.length) {
        add(
          t,
          "時間",
          [],
          1,
          false,
          o.hours[0] + "時〜" + ((o.hours.at(-1)! + 1) % 24) + "時",
        );
        hours =
          hours === undefined
            ? o.hours
            : hours.filter((h) => o.hours.includes(h));
      }
    }
  }
  if (guns && !guns.length)
    conflicts.add("全目標に共通の指定武器なし。持ち替えが必要です");
  if (hours && !hours.length) conflicts.add("指定時間帯が重なりません");
  for (const wear of outfits)
    if (wear.every((g) => g.some((id) => avoid.has(id))))
      conflicts.add("着用必須の装備と禁止条件が重なります");
  return { goods: [...goods.entries()], conflicts: [...conflicts], guns };
}

export function splitSupplies(goods: ReturnType<typeof pack>["goods"]) {
  const sections: Record<SupplySection, typeof goods> = {
    bring: [],
    collect: [],
    conditions: [],
  };
  for (const row of goods) sections[supplySections[row[1].kind]].push(row);
  return sections;
}

export function plans(c: Catalog, p: Profile) {
  const valid = c.tasks.filter(
    (t) => (t.story ? p.story : p.side) && p.status[t.id] === "active",
  );
  const completed = c.tasks.filter(
    (t) => !t.story && !p.status[t.id] && t.req.length,
  );
  return c.maps
    .filter((m) => validArea(p, m))
    .map((map) => {
      const candidates = valid
        .map((task) => ({ task, goals: here(task, p, map.id) }))
        .filter((e) => e.goals.length > 0)
        .map((e) => ({ ...e, access: keyAccess(e.goals, p, map.id) }));
      const ready = candidates.filter((e) => e.access === "ready");
      const conditional = candidates.filter(
        (e) => e.access === "conditional",
      ).length;
      const partial = candidates.filter((e) => e.access === "partial").length;
      const entries = p.rank === "所持鍵のみ" ? ready : candidates;
      const finishable = new Set(
        ready
          .filter(
            ({ task, goals }) =>
              !task.story &&
              task.objectives.every(
                (o) =>
                  o.optional ||
                  !remaining(p, task, o) ||
                  goals.includes(o) ||
                  o.type.startsWith("give"),
              ),
          )
          .map((e) => e.task.id),
      );
      const count = entries.length;
      const xp = ready.reduce(
        (n, e) => n + (finishable.has(e.task.id) ? e.task.xp : 0),
        0,
      );
      const unlock = completed.filter(
        (t) =>
          t.req.some(
            (r) => finishable.has(r.task) && r.status.includes("complete"),
          ) &&
          t.req.every((r) =>
            r.status.includes(
              finishable.has(r.task) ? "complete" : p.status[r.task],
            ),
          ),
      ).length;
      const score = {
        同時進行: ready.length,
        経験値: xp,
        Kappa: ready.filter((e) => e.task.kappa).length,
        ストーリー: ready.filter((e) => e.task.story).length,
        後続解放: unlock,
        所持鍵のみ: ready.length,
      }[p.rank];
      return {
        map,
        entries,
        candidates,
        ready,
        conditional,
        partial,
        xp,
        unlock,
        score,
        count,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.ready.length - a.ready.length ||
        b.xp - a.xp ||
        Number(!!b.count) - Number(!!a.count) ||
        a.map.name.localeCompare(b.map.name),
    );
}
type Plan = ReturnType<typeof plans>[number];

// null follows the key inventory. An array (including []) is an explicit selection.
export function selectedEntries(plan: Plan, chosen: Profile["chosen"]) {
  return chosen === null
    ? plan.ready
    : plan.entries.filter((e) => chosen.includes(e.task.id));
}

export type Result = "生還" | "死亡" | "ランスルー";
export function settle(
  p: Profile,
  entries: Entry[],
  changes: Record<string, number>,
  outcome: Result,
  completed: string[] = [],
) {
  const progress = { ...p.progress };
  let next = p;
  for (const { task: t, goals } of entries) {
    if (completed.includes(t.id) && p.status[t.id] === "active")
      next = mark(next, t.id, "complete");
    for (const o of goals) {
      const id = uid(t, o);
      if (
        outcome !== "生還" &&
        ["findQuestItem", "findItem", "extract"].includes(o.type)
      )
        continue;
      if (changes[id])
        progress[id] = Math.min(
          o.count,
          (progress[id] || 0) + Math.max(0, changes[id]),
        );
    }
  }
  return { ...next, progress, chosen: null, packed: [], map: "" };
}

// User changes should only invalidate preparation that is no longer applicable.
export function reconcile(
  c: Catalog,
  previous: Profile,
  next: Profile,
): Profile {
  if (next.chosen === null && !next.packed.length) return next;
  const before = plans(c, previous);
  const old = before.find((r) => r.map.id === previous.map) || before[0];
  const after = plans(c, next);
  const area = after.find((r) => r.map.id === (next.map || old?.map.id));
  if (!area) return { ...next, map: "", chosen: null, packed: [] };
  const chosen =
    next.chosen?.filter((id) => area.entries.some((e) => e.task.id === id)) ??
    null;
  if (area.map.id !== old?.map.id) {
    // A jump from a task can explicitly select targets on the new map.
    return {
      ...next,
      map: area.map.id,
      chosen: next.chosen === previous.chosen ? null : chosen,
      packed: [],
    };
  }
  const packedGoods = (
    plan: Plan,
    profile: Profile,
    selection: string[] | null,
  ) => {
    const selected = selectedEntries(plan, selection);
    return new Map(
      pack(selected, profile, area.map.id).goods.map(([k, v]) => [
        area.map.id + k,
        v,
      ]),
    );
  };
  const oldGoods = packedGoods(old, previous, previous.chosen);
  const newGoods = packedGoods(area, next, chosen);
  const packed = next.packed.filter((k) => {
    const item = newGoods.get(k);
    if (!item || item.n > (oldGoods.get(k)?.n ?? 0)) return false;
    if (item.kind !== "鍵" && item.kind !== "持込") return true;
    // Losing a checked key invalidates the packing check, even with a spare alternative.
    return !item.ids.some(
      (id) => previous.keys.includes(id) && !next.keys.includes(id),
    );
  });
  return { ...next, map: area.map.id, chosen, packed };
}
