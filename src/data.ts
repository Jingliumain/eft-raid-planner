import { invoke, isTauri } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  dialogueReason,
  type Area,
  type Mode,
  type Catalog,
  type Item,
  type Objective,
  type Task,
} from "./model";

const native = isTauri();
let db: Promise<Database> | undefined;
function sqlite() {
  return (db ??= Database.load("sqlite:planner.db").then(async (d) => {
    await d.execute(
      "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
    );
    return d;
  }));
}
let webdb: Promise<IDBDatabase> | undefined;
async function webDatabase() {
  return (webdb ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("raid-planner", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
async function local(
  key: string,
  value?: string,
  previous?: string,
): Promise<string | undefined> {
  const d = await webDatabase();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(
      "kv",
      value === undefined ? "readonly" : "readwrite",
    );
    const store = tx.objectStore("kv");
    let req: IDBRequest;
    try {
      if (previous !== undefined) store.put(previous, "profiles:previous");
      req = value === undefined ? store.get(key) : store.put(value, key);
      // All writes in the transaction have been queued, including the
      // recovery copy. Start commit now in case the user closes the tab.
      if (key === "profiles" && value !== undefined) tx.commit?.();
    } catch (error) {
      tx.abort();
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(req.result as string);
    tx.onabort = () => reject(tx.error);
  });
}
export async function get(key: string) {
  if (!native) return local(key);
  return (
    await (
      await sqlite()
    ).select<{ v: string }[]>("SELECT v FROM kv WHERE k=$1", [key])
  )[0]?.v;
}
export async function put(key: string, value: string) {
  if (!native) {
    await local(key, value);
    return;
  }
  await (
    await sqlite()
  ).execute("INSERT OR REPLACE INTO kv(k,v) VALUES ($1,$2)", [key, value]);
}
// Keep the recovery copy and replacement in one durable transaction.
export async function replaceProfiles(previous: string, next: string) {
  if (!native) {
    await local("profiles", next, previous);
    return;
  }
  await (
    await sqlite()
  ).execute(
    "INSERT OR REPLACE INTO kv(k,v) VALUES ('profiles:previous',$1),('profiles',$2)",
    [previous, next],
  );
}
export { readBackup, type Archive } from "./backup";

export async function download(url: string) {
  if (native) return invoke<string>("download", { source: url });
  const r = await fetch(
    import.meta.env.DEV ? url.replace("https://", "/remote/") : url,
    {
      signal: AbortSignal.timeout(50000),
      // The API allows eight days of browser caching. Revalidate when the
      // app refreshes its own catalog, including on manual refresh.
      cache: url.startsWith("https://json.tarkov.dev/")
        ? "no-cache"
        : "default",
    },
  );
  if (!r.ok) throw Error("HTTP " + r.status);
  return r.text();
}
export function external(url: string) {
  if (
    !/^https:\/\/(escapefromtarkov\.fandom\.com|tarkov\.dev|github\.com|creativecommons\.org|store\.steampowered\.com\/news\/app\/3932890\/view)\//.test(
      url,
    )
  )
    return;
  if (native) void openUrl(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}
export const geometryUrl =
  "https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json";
export const storyUrl =
  "https://raw.githubusercontent.com/szepiz/tarkov-quest-data/main/api/maps.json";
const catalogs = ["tasks", "traders", "items", "maps"];
export async function fetchCatalog(
  mode: Mode,
  old?: Catalog,
  onProgress?: (loaded: number, total: number) => void,
) {
  const base = "https://json.tarkov.dev/" + mode + "/";
  const json = async (url: string) => JSON.parse(await download(url));
  const warnings: string[] = [];
  let loaded = 0;
  // Each section is three requests. Allow at most two sections at a time
  // and merge them in the same order regardless of network timing.
  async function section(ep: string) {
    const [data, ja, en] = await Promise.all([
      json(base + ep),
      json(base + ep + "_ja").catch(() => null),
      json(base + ep + "_en"),
    ]);
    onProgress?.(++loaded, catalogs.length);
    return { ep, data, ja, en };
  }
  const [geometry, story, season, seasonText, first] = await Promise.all([
    json(geometryUrl).catch(() => null),
    json(storyUrl).catch(() => null),
    mode === "pvp-season" ? json(base + "season") : undefined,
    mode === "pvp-season"
      ? json(base + "season_en").catch(() => null)
      : undefined,
    Promise.all(catalogs.slice(0, 2).map(section)),
  ]);
  const rest = await Promise.all(catalogs.slice(2).map(section));
  const files: Record<string, any> = {};
  for (const { ep, data, ja, en } of [...first, ...rest]) {
    files[ep] = data.data;
    files[ep + "_en"] = en.data;
    files[ep + "_ja"] = ja?.data || {};
    if (!ja) warnings.push(ep + " の日本語訳を取得できません");
  }
  if (mode === "pvp-season" && !season?.data?.id)
    throw Error("シーズン情報が取得できません");
  const c = normalize(files, mode, geometry, story);
  c.season = season?.data.id;
  if (c.season) {
    const name = seasonText?.data?.[season.data.name];
    if (typeof name === "string" && name.trim()) c.seasonName = name.trim();
    else if (old?.season === c.season) c.seasonName = old.seasonName;
  }
  if (season?.data.end && season.data.end < Date.now())
    warnings.push("配信中のシーズン情報は終了日を過ぎています");
  if (!c.tasks.some((t) => t.story)) {
    warnings.push("ストーリー取得失敗。保存済みの章のみ使用");
    c.tasks.push(...(old?.tasks.filter((t) => t.story) || []));
    c.storyDate = old?.storyDate;
  }
  if (!c.maps.some((m) => m.geometry?.svgPath)) {
    warnings.push("地図設定の取得失敗");
    for (const m of c.maps)
      m.geometry = old?.maps.find((x) => x.id === m.id)?.geometry;
  }
  c.warnings = warnings;
  if (!validCatalog(c, mode)) throw Error("カタログの形式が不正です");
  return c;
}
// External records vary between task kinds. Reduce them to the local model before caching.
type Raw = Record<string, any>;
const list = (x: Raw) => Object.values(x || {}) as Raw[];
const ids = (a: any[] = []) =>
  a.map((x) => (typeof x === "string" ? x : x?.id)).filter(Boolean) as string[];
const groups = (a: any[] = []) =>
  a.map((x) => ids(Array.isArray(x) ? x : [x])).filter((x) => x.length);
const slug = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "-");
// A missing translation can contain the raw task ID or its localization key.
function taskTitle(value: unknown, fallback: string) {
  const text = typeof value === "string" ? value.trim() : "";
  return !text || /^[0-9a-f]{24}(?: name)?$/i.test(text) ? fallback : text;
}
export function normalize(
  f: Raw,
  mode: Mode,
  geometry: Raw[] | null,
  story: Raw | null,
): Catalog {
  const tr = (ep: string, id: string, fallback: string, en = false) =>
    (!en && f[ep + "_ja"]?.[id]) || f[ep + "_en"]?.[id] || fallback;
  const traders: Record<string, string> = {};
  for (const a of list(f.traders))
    traders[a.id] = tr("traders", a.name, a.normalizedName, true);
  const maps: Area[] = list(f.maps.maps)
    .filter((m) => !m.normalizedName.includes("tutorial"))
    .map((m) => {
      const s = m.normalizedName;
      const g = geometry?.find(
        (x) =>
          x.normalizedName ===
            (
              {
                "night-factory": "factory",
                "ground-zero-21": "ground-zero",
              } as Record<string, string>
            )[s] || x.normalizedName === s,
      )?.maps[0];
      return {
        id: m.id,
        slug: s,
        name: tr("maps", m.name, s, true),
        min: s === "ground-zero-21" ? 21 : m.minPlayerLevel || 0,
        max: m.maxPlayerLevel ?? 100,
        wiki: m.wiki,
        geometry: g
          ? {
              bounds: g.svgBounds || g.bounds,
              coordinateRotation: g.coordinateRotation,
              svgPath: g.svgPath,
              tilePath: g.tilePath,
              tileSize: g.tileSize,
              transform: g.transform,
              svgLayer: g.svgLayer,
              author: g.author,
              layers: g.layers,
            }
          : undefined,
        exits: list(m.extracts)
          .filter((x) => x.position)
          .map((e) => ({
            name: tr("maps", e.name, e.name, true),
            position: e.position,
            faction: e.faction,
            transferItem: e.transferItem ?? undefined,
          })),
        locks: list(m.locks)
          .filter((x) => x.position && x.key)
          .map((l) => ({ key: l.key, position: l.position })),
      };
    });
  const items: Record<string, Item> = {};
  for (const ep of ["items", "tasks"])
    for (const a of list(ep === "items" ? f.items.items : f.tasks.questItems)) {
      const props = a.properties || {},
        ammo = props.propertiesType === "ItemPropertiesAmmo";
      const en = tr(ep, a.name, a.normalizedName || a.id, true);
      items[a.id] = {
        id: a.id,
        name: tr(ep, a.name, en),
        short: tr(ep, a.shortName, en, true),
        en,
        wiki: a.wikiLink,
        key: !!a.types?.includes("keys"),
        price: a.avg24hPrice || 0,
        ammo: ammo ? props : undefined,
        allowed:
          props.propertiesType === "ItemPropertiesWeapon"
            ? props.allowedAmmo
            : undefined,
        offers: ammo
          ? (a.buyFromTrader || []).map((r: Raw) => ({
              trader: r.trader,
              price: r.price,
              currency: r.currency,
              minTraderLevel: r.minTraderLevel,
              taskUnlock: r.taskUnlock,
            }))
          : [],
      };
    }
  const tasks: Task[] = list(f.tasks.tasks)
    .filter((t) => !t.gameMode?.length || t.gameMode.includes(mode))
    .map((t) => {
      const en = taskTitle(f.tasks_en?.[t.name], t.normalizedName);
      const objectives: Objective[] = list(t.objectives).map((o) => {
        const from = o.timeFromHour ?? 0,
          to = o.timeUntilHour ?? 0;
        const hours = Array.from(
          { length: (to - from + 24) % 24 },
          (_, i) => (from + i) % 24,
        );
        // exit777 is reused by other locations. Work Smarter explicitly
        // requires the secret exit on Customs.
        const points = list(o.zones)
          .filter(
            (z) =>
              t.normalizedName !== "work-smarter" ||
              z.id !== "exit777" ||
              !t.map ||
              z.map === t.map,
          )
          .filter((z) => z.position)
          .map((z) => ({ ...z.position, map: z.map }));
        for (const x of list(o.possibleLocations))
          for (const pos of list(x.positions))
            points.push({ ...pos, map: x.map });
        const text = tr("tasks", o.description, o.type, true);
        const maps = [
          ...new Set([...ids(o.maps), ...points.map((x) => x.map)]),
        ];
        if (t.normalizedName === "work-smarter" && o.type === "visit" && t.map)
          maps.splice(0, maps.length, t.map);
        if (!maps.length && t.map && o.type !== "findItem") maps.push(t.map);
        return {
          id: o.id,
          type: o.type,
          count: o.count > 0 ? o.count : 1,
          text: tr("tasks", o.description, text),
          en: text,
          optional: !!o.optional,
          maps,
          points,
          items: ids(
            o.markerItem
              ? [o.markerItem]
              : o.questItem
                ? [o.questItem]
                : o.item
                  ? [o.item]
                  : o.items || o.useAny,
          ),
          fir: !!o.foundInRaid,
          keys: groups(o.requiredKeys),
          weapons: ids(o.usingWeapon),
          mods: groups(o.usingWeaponMods),
          wear: groups(o.wearing),
          avoid: ids(o.notWearing),
          hours,
        };
      });
      return {
        id: t.id,
        location: t.map ?? null,
        name: taskTitle(f.tasks_ja?.[t.name], en),
        en,
        story: false,
        trader: t.trader,
        xp: t.experience || 0,
        wiki: t.wikiLink,
        kappa: t.kappaRequired,
        min: t.minPlayerLevel || 0,
        faction: t.factionName || "Any",
        req: t.taskRequirements || [],
        traderReq: t.traderRequirements || [],
        unknown: list(t.otherRequirements).map((r) =>
          r.type === "dialogue" ? dialogueReason : "ゲーム内の特殊条件を確認",
        ),
        delay: t.availableDelaySecondsMax || t.availableDelaySecondsMin || 0,
        prestige: t.requiredPrestige || 0,
        excludes: list(t.failConditions)
          .filter(
            (o) => o.type === "taskStatus" && o.status?.includes("complete"),
          )
          .map((o) => o.task),
        objectives,
        keys: t.neededKeys || [],
      };
    });
  if (
    !tasks.length ||
    !maps.length ||
    !Object.values(items).some((i) => i.ammo) ||
    !Object.keys(traders).length ||
    tasks.some((t) => !t.id || !t.name || !t.objectives.length)
  )
    throw Error("APIデータの形式を確認してください");
  const byName = (name: string) =>
    maps
      .filter(
        (m) =>
          m.slug === slug(name) ||
          m.slug === slug(name) + "-21" ||
          m.slug === "night-" + slug(name),
      )
      .map((m) => m.id);
  for (const ch of list(story?.story?.chapters)) {
    const objectives: Objective[] = list(ch.objectives).map((o) => ({
      id: o.id,
      type: "story",
      count: 1,
      text: storyText(o.description),
      en: o.description,
      optional: o.type === "optional",
      maps: (o.maps || []).flatMap(byName),
      points: list(o.points).flatMap((x) =>
        byName(x.map).flatMap((map) =>
          list(x.pts)
            .slice(0, 1)
            .map((a) => ({ map, x: a.x, z: a.z })),
        ),
      ),
      items: [],
      need: o.needs,
      keys: [],
      weapons: [],
      mods: [],
      wear: [],
      avoid: [],
      hours: [],
      fir: false,
    }));
    tasks.push({
      id: "story-" + ch.id,
      name: ch.name,
      en: ch.name,
      story: true,
      trader: "story",
      xp: 0,
      wiki: ch.wikiLink,
      kappa: false,
      min: 0,
      faction: "Any",
      req: (ch.requires || []).map((r: string) => ({
        task: "story-" + r,
        status: ["complete"],
      })),
      traderReq: [],
      unknown: ch.autoStart ? [] : ["ゲーム内で章の開始を確認"],
      delay: 0,
      prestige: 0,
      excludes: [],
      keys: [],
      objectives,
    });
  }
  return {
    tasks,
    maps,
    items,
    traders,
    updated: Date.now(),
    exitVersion: 1,
    warnings: [],
    storyDate: story?.generatedAt,
  };
}
function storyText(s: string) {
  return s
    .replace(/^Talk to (.+)$/, "$1 と話す")
    .replace(/^Escape (.+)$/, "$1 から脱出する")
    .replace(/^Visit (.+)$/, "$1 を訪れる")
    .replace(/^Ensure access to (.+)$/, "$1 に入れるようにする")
    .replace(
      /^Survive and extract from (.+) or visit .+ 3 times$/,
      "$1 から生還するか、3回訪れる",
    );
}

// Both cached and newly normalized records must be usable by plans and the map.
function validCatalog(c: Catalog, mode: Mode): boolean {
  const dict = (x: unknown) =>
    !!x && typeof x === "object" && !Array.isArray(x);
  const strings = (x: unknown) =>
    Array.isArray(x) && x.every((a) => typeof a === "string");
  const groups = (x: unknown) => Array.isArray(x) && x.every(strings);
  const validArea = (m: Area) => {
    const g = m.geometry;
    return (
      typeof m.id === "string" &&
      typeof m.name === "string" &&
      Number.isFinite(m.min) &&
      Number.isFinite(m.max) &&
      Array.isArray(m.exits) &&
      m.exits.every(
        (e) =>
          dict(e.position) &&
          typeof e.name === "string" &&
          (e.transferItem == null ||
            (typeof e.transferItem.item === "string" &&
              Number.isFinite(e.transferItem.count))),
      ) &&
      Array.isArray(m.locks) &&
      m.locks.every((l) => dict(l.position)) &&
      (!g ||
        (g.bounds?.length === 2 &&
          g.bounds.every((b) => b.length === 2 && b.every(Number.isFinite)) &&
          (g.layers == null ||
            (Array.isArray(g.layers) && g.layers.every(dict)))))
    );
  };
  const validGoal = (o: Objective) =>
    typeof o.id === "string" &&
    typeof o.text === "string" &&
    typeof o.type === "string" &&
    Number.isFinite(o.count) &&
    strings(o.maps) &&
    strings(o.items) &&
    strings(o.weapons) &&
    groups(o.keys) &&
    groups(o.mods) &&
    groups(o.wear) &&
    strings(o.avoid) &&
    Array.isArray(o.hours) &&
    Array.isArray(o.points) &&
    o.points.every(dict);
  const validTask = (t: Task) =>
    typeof t.id === "string" &&
    (t.location == null || typeof t.location === "string") &&
    typeof t.name === "string" &&
    typeof t.en === "string" &&
    strings(t.excludes) &&
    strings(t.unknown) &&
    Array.isArray(t.req) &&
    t.req.every((r) => r.task && strings(r.status)) &&
    Array.isArray(t.traderReq) &&
    t.traderReq.every(dict) &&
    Array.isArray(t.keys) &&
    t.keys.every((k) => strings(k.keys)) &&
    Array.isArray(t.objectives) &&
    t.objectives.every(validGoal);
  if (
    !c ||
    !Number.isFinite(c.updated) ||
    (c.seasonName !== undefined && typeof c.seasonName !== "string") ||
    !strings(c.warnings) ||
    !dict(c.traders) ||
    !dict(c.items)
  )
    return false;
  if (mode === "pvp-season" && (!c.season || typeof c.season !== "string"))
    return false;
  const items = Object.values(c.items);
  return (
    items.some((i) => i.ammo) &&
    items.every(
      (i) =>
        typeof i.id === "string" &&
        typeof i.name === "string" &&
        typeof i.short === "string" &&
        Array.isArray(i.offers) &&
        i.offers.every(dict),
    ) &&
    Array.isArray(c.maps) &&
    c.maps.length > 0 &&
    c.maps.every(validArea) &&
    Array.isArray(c.tasks) &&
    c.tasks.length > 0 &&
    c.tasks.every(validTask)
  );
}
export function readCatalog(
  raw: string | undefined,
  mode: Mode,
): Catalog | undefined {
  if (!raw) return;
  try {
    const c: Catalog = JSON.parse(raw);
    if (!validCatalog(c, mode)) return;
    // Existing offline catalogs already contain the English title.
    for (const t of c.tasks) t.name = taskTitle(t.name, t.en);
    return c;
  } catch {
    return;
  }
}
