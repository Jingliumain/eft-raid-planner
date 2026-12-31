import {
  fresh,
  modes,
  ranks,
  mark,
  uid,
  type Profile,
  type Mode,
  type Catalog,
} from "./model";
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const required = Object.keys(fresh());
export type Archive = { version: 1; profiles: Record<string, Profile> };
export function readBackup(raw: string): Archive {
  const a = JSON.parse(raw);
  if (
    a?.version !== 1 ||
    !record(a.profiles) ||
    !Object.keys(a.profiles).length
  )
    throw Error("EFT Raid Planner のバックアップを指定してください");
  const profiles: Record<string, Profile> = {};
  for (const [key, v] of Object.entries(a.profiles)) {
    if (
      !Object.keys(modes).includes(key) &&
      !/^pvp-season:[a-z0-9-]+$/i.test(key)
    )
      throw Error("モードが不正です");
    if (!record(v) || !required.every((k) => Object.hasOwn(v, k)))
      throw Error("プロフィールに必須項目がありません");
    const p = v as Profile;
    const dict = (d: any, check: (n: any) => boolean) =>
      d &&
      typeof d === "object" &&
      !Array.isArray(d) &&
      Object.entries(d).every(
        ([k, n]) =>
          /^[a-z0-9_/-]+$/i.test(k) &&
          !["__proto__", "constructor"].includes(k) &&
          check(n),
      );
    const strings = (xs: any) =>
      Array.isArray(xs) && xs.every((x) => typeof x === "string");
    if (
      !Number.isInteger(p.level) ||
      p.level < 1 ||
      p.level > 100 ||
      !["USEC", "BEAR"].includes(p.faction) ||
      !ranks.includes(p.rank) ||
      !dict(p.status, (n) =>
        ["active", "available", "complete", "failed", "locked"].includes(n),
      ) ||
      ![p.ll, p.rep, p.progress, p.completedAt].every((x) =>
        dict(x, Number.isFinite),
      ) ||
      !strings(p.keys) ||
      !strings(p.packed) ||
      (p.chosen !== null && !strings(p.chosen)) ||
      typeof p.map !== "string" ||
      !Number.isInteger(p.prestige) ||
      p.prestige < 0 ||
      ![p.story, p.side, p.setup].every((x) => typeof x === "boolean")
    )
      throw Error("進捗データが不正です");
    profiles[key] = p;
  }
  return { version: 1, profiles };
}

export function preview(current: Archive, next: Archive) {
  const name = (k: string) =>
    modes[k as Mode] || modes["pvp-season"] + " (" + k.slice(11) + ")";
  const summary = (p: Profile | undefined) => {
    if (!p) return "なし";
    const states = Object.values(p.status);
    return (
      `Lv.${p.level}・鍵 ${p.keys.length}個・進行中 ` +
      states.filter((s) => s === "active").length +
      " 件・完了 " +
      states.filter((s) => s === "complete").length +
      " 件"
    );
  };
  const lines = [
    ...new Set([
      ...Object.keys(current.profiles),
      ...Object.keys(next.profiles),
    ]),
  ].map(
    (key) =>
      name(key) +
      "　" +
      summary(current.profiles[key]) +
      " → " +
      (next.profiles[key] ? summary(next.profiles[key]) : "削除"),
  );
  return [
    "全モードを置き換えますか？（現在 → 復元後）",
    ...lines,
    "現在の進捗は前回分として端末に退避します。",
  ].join("\n");
}

// Copy only IDs present in this season. A task's state, completion time and
// counters travel together so we never mix two different runs of a quest.
export function seasonCopy(c: Catalog, source: Profile, target: Profile) {
  if (!c.season) throw Error("シーズンが未確認です");
  const next = structuredClone(target);
  const ids = (p: Profile) =>
    new Set([
      ...Object.keys(p.status),
      ...Object.keys(p.progress).map((k) => k.split("/")[0]),
    ]);
  const recorded = ids(target);
  const tasks = new Map(c.tasks.map((t) => [t.id, t]));
  let copied = 0,
    kept = 0,
    missing = 0;
  for (const id of ids(source)) {
    const task = tasks.get(id);
    if (!task) {
      missing++;
      continue;
    }
    if (recorded.has(id)) {
      kept++;
      continue;
    }
    const state = source.status[id];
    if (state) next.status[id] = state;
    if (state === "complete" && source.completedAt[id] !== undefined)
      next.completedAt[id] = source.completedAt[id];
    let hasProgress = false;
    for (const goal of task.objectives) {
      const key = uid(task, goal);
      if (source.progress[key] === undefined) continue;
      next.progress[key] = Math.min(goal.count, source.progress[key]);
      hasProgress = true;
    }
    if (state || hasProgress) copied++;
    else missing++;
  }
  if (
    !target.setup &&
    !recorded.size &&
    target.level === 1 &&
    target.faction === "USEC"
  )
    next.faction = source.faction;
  if (target.level === 1) next.level = source.level;
  if (!target.prestige) next.prestige = source.prestige;
  for (const k of ["ll", "rep"] as const)
    for (const id of Object.keys(c.traders))
      if (source[k][id] !== undefined) next[k][id] ??= source[k][id];
  for (const id of source.keys)
    if (c.items[id]?.key && !next.keys.includes(id)) next.keys.push(id);
  const changed =
    copied > 0 ||
    next.level !== target.level ||
    next.faction !== target.faction ||
    next.prestige !== target.prestige ||
    next.keys.length !== target.keys.length ||
    Object.keys(next.ll).length !== Object.keys(target.ll).length ||
    Object.keys(next.rep).length !== Object.keys(target.rep).length;
  if (changed) next.setup ||= source.setup;
  return { profile: next, copied, kept, missing, changed };
}

export function trackerProfile(
  raw: string,
  mode: Mode,
  c: Catalog,
  p: Profile,
) {
  const data = JSON.parse(raw);
  if (!record(data) || "profiles" in data) return null;
  const selected =
    data[mode === "regular" ? "pvp" : mode === "pve" ? "pve" : "seasonal"];
  if (!record(selected) || !record(selected.taskCompletions)) return null;
  let profile = p,
    count = 0;
  for (const t of c.tasks) {
    const row = selected.taskCompletions[t.id];
    const failed = record(row) && row.failed === true;
    if (
      row === true ||
      failed ||
      (record(row) && (row.complete === true || row.completed === true))
    ) {
      profile = mark(profile, t.id, failed ? "failed" : "complete", 0);
      count++;
    }
  }
  if (!count) throw Error("対応する完了記録がありません");
  return { profile, count };
}

export function saveQueue(
  write: (
    next: string,
    previous?: string,
    recovery?: "previous" | "reset",
  ) => Promise<void>,
) {
  let last = Promise.resolve();
  return (a: Archive, before?: Archive, recovery?: "previous" | "reset") => {
    const next = JSON.stringify(a),
      previous = before && JSON.stringify(before);
    last = last.catch(() => {}).then(() => write(next, previous, recovery));
    return last;
  };
}
export function exportFile(a: Archive, prefix = "EFT-Raid-Planner") {
  const element = document.createElement("a");
  element.href = URL.createObjectURL(
    new Blob([JSON.stringify(a, null, 2)], { type: "application/json" }),
  );
  element.download =
    prefix + "-" + new Date().toISOString().slice(0, 10) + ".json";
  element.click();
  setTimeout(() => URL.revokeObjectURL(element.href), 2000);
}
