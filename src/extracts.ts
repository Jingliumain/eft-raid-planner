import type { Area, Catalog } from "./model";
import { oldExitName, untarSeason } from "./season";

type Exit = Area["exits"][number];

// Season 2 reports, not a determination that the exit is open in this raid.
// https://x.com/You_meany/status/2137020707322405008
// https://outputlag.com/guides/tarkov-season-2-extracts-gps/
const reports: Record<string, Record<string, string>> = {
  "ground-zero": {
    "Meat Truck Hatch":
      "地下のオレンジ色のバス脇、緑の窓の小部屋。バックパック不可。ソロ限定かは要確認",
    "Nakatani Basement Stairs": "持久力 Lv.5",
    "Emercom Checkpoint": "開始約15分後に開放",
    "Tartowers Sales Office": "暗号メモ Adaptation",
  },
  customs: {
    "Trailer Park": "GPSを携帯",
    "ZB-1011": "時間経過で開放（約10分の報告）",
    "ZB-1013": "倉庫4で通電し、地下の扉をZB-1013キーで解錠",
    "Railroad to Reserve": "ソロ限定・開始約10分後に開放",
    "Old Gas Station": "地下へ。緑の煙が目印",
    "Smugglers' Boat": "暗号メモ Voron",
    "Smugglers' Bunker (ZB-1012)": "暗号メモ Voron",
  },
  woods: {
    Outskirts: "GPSを携帯",
    "Village Ford": "廃村の川岸。持久力 Lv.7 との報告（要確認）",
    "ZB-016": "時間経過で開放。緑の煙を確認",
    "ZB-014": "ZB-014キーと緑の煙を確認",
    "RUAF Gate": "時間経過で開放。ソロ限定かは要確認",
    "Abandoned UN Post": "装備・人数の制限は要確認",
  },
  interchange: {
    "Roadside Pipeline":
      "ソロ・バックパック不可との報告。必要スキルを含め諸説あり、現地で要確認",
    "Exit to Railway": "南西の線路。北西の Railway Exfil とは別。条件は要確認",
    "Railway Exfil": "開始約15分後に開放",
    "Hole in the Fence": "バックパック不可",
    "Saferoom Exfil": "通電して #11SR を使用。地下の扉を閉める",
  },
  shoreline: {
    Tunnel: "知性 Lv.7",
    "Railway Bridge": "開始約10分後に開放。ソロ限定かは要確認",
    "Pier Boat": "時間経過で開放",
  },
  lighthouse: {
    "Passage to Shoreline": "バックパック不可",
    "Armored Train": "時間経過で開放",
    "Southern Road": "時間経過で開放",
  },
  "streets-of-tarkov": {
    "Sewer River": "バックパック不可",
    "Stylobate Building Elevator": "時間経過で開放",
    "Crash Site": "時間経過で開放",
  },
};

// The same feed contains the standard exits and the seasonal variants.
// Prefer the appropriate name only when both records share the actual spot.
const variants: Record<string, string> = {
  "UN Dorms V-Ex": "Dorms V-Ex",
  "UN Police Cordon V-Ex": "Police Cordon V-Ex",
  "UN Bridge V-Ex": "Bridge V-Ex",
  "UN Road to North V-Ex": "Road to North V-Ex",
  "UN Primorsky V-Ex": "Primorsky Ave Taxi V-Ex",
  "UN Power Station V-Ex": "Power Station V-Ex",
  "Abandoned UN Post": "UN Roadblock North",
  "Passage to Shoreline": "Path to Shoreline",
};
const additions = new Set([
  "Village Ford",
  "Meat Truck Hatch",
  "Roadside Pipeline",
  "Exit to Railway",
  "Power plant transformer",
  "Flooded Basement",
  "Povodyr's Path",
  "UN Road to Reserve V-Ex",
  ...Object.keys(variants),
]);

export function exitDetails(area: Area, c: Catalog) {
  const seasonal = c.season === untarSeason;
  const hidden = new Set<Exit>();
  const also = new Map<Exit, string>();
  for (const v of area.exits) {
    const sewer = v.name === "Sewer River" && v.faction === "shared";
    if (v.faction === "scav" || (!sewer && !Object.hasOwn(variants, v.name)))
      continue;
    const original = area.exits.find(
      (e) =>
        e.faction === "pmc" &&
        e.name === (sewer ? v.name : variants[v.name]) &&
        e.position.x === v.position.x &&
        e.position.z === v.position.z &&
        e.position.y === v.position.y,
    );
    if (!original) continue;
    hidden.add(seasonal ? original : v);
    if (seasonal && !sewer) also.set(v, original.name);
  }
  return area.exits
    .filter((e) => !hidden.has(e) && (seasonal || !/^UN .*V-Ex$/.test(e.name)))
    .map((e) => {
      const { name, transferItem } = e;
      const alternate = also.get(e);
      const previous = oldExitName(area.slug, alternate || name);
      const notes: string[] = [];
      if (alternate) notes.push("同じ位置 " + alternate);
      if (previous) notes.push("旧名 " + previous);
      if (transferItem) {
        const { item, count } = transferItem;
        const label =
          item === "569668774bdc2da2298b4568"
            ? "基本 " + count + " EUR"
            : (c.items[item]?.en || "指定品") + " × " + count;
        notes.push(label);
      }
      if (seasonal && e.faction !== "scav") {
        if (/^UN .*V-Ex$/.test(name))
          notes.push(
            "国連軍と非敵対・車両あり" +
              (transferItem ? "" : "・ユーロ額は現地確認"),
          );
        else if (
          /^UN (?:Checkpoint|Roadblock South|Expo Checkpoint)/.test(name)
        )
          notes.push("国連軍と非敵対");
        else if (name.includes("(Flare)")) notes.push("信号エリアで緑フレア");
        else if (/\(Co-op\)/i.test(name))
          notes.push("PMCとプレイヤーScavで協力");
        const report = reports[area.slug]?.[name];
        if (typeof report === "string" && !transferItem) notes.push(report);
      }
      return {
        ...e,
        recent: additions.has(name) || (seasonal && name === "Sewer River"),
        info: notes.join(" · "),
      };
    });
}
