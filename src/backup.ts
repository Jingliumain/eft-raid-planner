import {
  fresh,
  modes,
  ranks,
  mark,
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
      "進行中 " +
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
  write: (next: string, previous?: string) => Promise<void>,
) {
  let last = Promise.resolve();
  return (a: Archive, before?: Archive) => {
    const next = JSON.stringify(a),
      previous = before && JSON.stringify(before);
    last = last.catch(() => {}).then(() => write(next, previous));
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
