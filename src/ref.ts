import type { Catalog, Task } from "./model";
import { earlyGoals, type EarlyTask } from "./early";

export const ref = "6617beeaa9cfa777ca915b7c";
export const skier = "58330581ace78e27b8b10cee";
const fence = "579dc571d53a0658a154fbec";
const lightkeeper = "638f541a29ffd1183d187f57";
const unlock = "6a5e9a5e11ef8ccb6404a18b";
export const partTwo = "6a5e9c2d9dd9659e63089e7d";

export function unlocksRef(t: Task) {
  return t.trader === skier && /^easy money\s*[-–—]\s*part 1\b/i.test(t.en);
}

// Season PvP IDs and objectives from the season view of eftarkov.com.
// Shared locations, weapons and item IDs are from the matching tarkov.dev
// objectives. The Arena branch of the regular profile is not in this chain.
export function refTasks(c: Catalog): EarlyTask[] {
  const { idFor, goal } = earlyGoals(c);
  const customs = idFor("customs");
  if (!customs || !c.traders[ref] || !c.traders[skier]) return [];
  const balancing = "6a5e9d8b9dd9659e63089e88",
    pacas = "6a5e9e7cb544112ece0e7c74",
    surprise = "6a5e9f85afa16442590ef9c6",
    distraction = "6a5ea048d1e364bcf9052508",
    champion = "6a5ea488b544112ece0e7c82",
    conscience = "6a5ea590b544112ece0e7c98",
    fires = "6a5ea98f7e1e8250e20dc5bc",
    decisions = "6a5eaa4c9dd9659e63089ead",
    gift = "6a5eab1d11ef8ccb6404a1af";
  const atCustoms = (x: number, y: number, z: number) => ({
    map: customs,
    x,
    y,
    z,
  });
  const keys = [["664d4b0103ef2c61246afb56"]];
  const evidence = (to: string) => [
    {
      ...goal(
        "intel",
        "findQuestItem",
        "Customsの3階建て寮210号室でRefに関する証拠を入手",
        ["customs"],
        1,
      ),
      keys,
      points: [atCustoms(183.1, 2.81, 164.01)],
    },
    goal("deliver", "giveQuestItem", to + "に証拠を渡す", [], 1),
  ];
  const branch =
    "証拠の提出先はFence・Ref・Lightkeeperのうち1人です。提出前に報酬と他の依頼への影響を確認してください。";
  const tnt = goal(
    "tnt",
    "plantItem",
    "Ground Zero のカフェ2階に TP-200 を設置",
    ["ground-zero", "ground-zero-21"],
    3,
  );
  const rows: EarlyTask[] = [
    {
      id: unlock,
      name: "Easy Money - Part 1",
      trader: skier,
      min: 10,
      xp: 3000,
      location: customs,
      traderReq: [
        {
          trader: skier,
          requirementType: "level",
          compareMethod: ">=",
          value: 2,
        },
      ],
      note: "Ref解放タスク。支給ポスター3枚のうち1枚を候補のいずれかに貼り、Skierに報告して報酬を受け取ります。",
      objectives: [
        {
          ...goal(
            "poster",
            "plantItem",
            "Customs の Scav 拠点の居住区に Bison vs Undertaker ポスターを1枚貼る",
            ["customs"],
            1,
          ),
          items: ["675a0288c3102563bd01c9c3"],
          points: [
            atCustoms(203.19, 1.98, -116.58),
            atCustoms(206.75, 2.05, -120.2),
            atCustoms(192.34, 2.17, -103.75),
            atCustoms(187.22, 2.17, -101.97),
            atCustoms(206.88, 1.98, -124.64),
          ],
        },
      ],
    },
    {
      id: partTwo,
      name: "Easy Money - Part 2",
      min: 10,
      xp: 2900,
      requires: unlock,
      note: "Ref解放後に受注。飲み物と食料はそれぞれレイドで見つけたものが対象です。",
      objectives: [
        { ...goal("drinks", "giveItem", "飲み物を渡す", [], 5), fir: true },
        { ...goal("food", "giveItem", "食料を渡す", [], 5), fir: true },
      ],
    },
    {
      id: balancing,
      name: "Balancing - Part 1",
      xp: 5100,
      requires: partTwo,
      note: "マップ指定なし。Steyr AUGを使用します。",
      objectives: [
        {
          ...goal("scavs", "shoot", "Steyr AUG で Scav を倒す", [], 5),
          weapons: [
            "62e7c4fba689e8c9c50dfc38",
            "63171672192e68c5460cebc5",
            "6718817435e3cfd9550d2c27",
          ],
        },
      ],
    },
    {
      id: pacas,
      name: "Balancing - Part 2",
      xp: 7000,
      requires: balancing,
      note: "マップ指定なし。キル時の防具を確認してください。",
      objectives: [
        {
          ...goal("pmcs", "shoot", "PACA 系防具を着て PMC を倒す", [], 2),
          wear: [
            ["5648a7494bdc2d9d488b4583"],
            ["607f20859ee58b18e41ecd90"],
            ["62a09d79de7ac81993580530"],
          ],
        },
      ],
    },
    {
      id: surprise,
      name: "Surprise",
      xp: 3600,
      requires: pacas,
      note: "レイドで見つけた防弾プレートが対象です。",
      objectives: [
        {
          ...goal(
            "plates",
            "giveItem",
            "クラス4以上の防弾プレートを渡す",
            [],
            3,
          ),
          fir: true,
        },
      ],
    },
    {
      id: distraction,
      name: "Create a Distraction - Part 1",
      xp: 5000,
      requires: surprise,
      location: tnt.maps[0],
      note: "カフェの2階にTP-200を3個持ち込みます。",
      objectives: [
        {
          ...tnt,
          items: ["60391b0fb847c71012789415"],
          points: tnt.maps.map((map) => ({
            map,
            x: 107.46,
            y: 29.09,
            z: 148.06,
          })),
        },
      ],
    },
    {
      id: "6a5ea1022adb59a1d9068db4",
      name: "Create a Distraction - Part 2",
      xp: 10000,
      requires: distraction,
      location: idFor("streets-of-tarkov"),
      note: "依頼中はKabanとKollontay本人を倒さないでください。",
      objectives: [
        goal(
          "guards",
          "shoot",
          "Kaban または Kollontay の護衛を倒す（ボス本人は倒さない）",
          ["streets-of-tarkov"],
          2,
        ),
      ],
    },
    {
      id: champion,
      name: "Against the Conscience - Part 1",
      trader: fence,
      min: 10,
      xp: 11700,
      location: customs,
      requires: distraction,
      note: "Fenceの関連依頼。3階建て寮の210号室には Dorm overseer key を持参します。",
      objectives: [
        {
          ...goal(
            "room",
            "visit",
            "元チャンピオンの部屋を探す",
            ["customs"],
            1,
          ),
          keys,
          points: [atCustoms(179.94, 3.98, 164.8)],
        },
        {
          ...goal(
            "body",
            "visit",
            "元チャンピオンの身に何があったか調べる",
            ["customs"],
            1,
          ),
          keys,
          points: [atCustoms(182.77, 3.41, 163.85)],
        },
        goal("survive", "extract", "Customs から生還する", ["customs"], 1),
      ],
    },
    {
      id: conscience,
      name: "Against the Conscience - Part 2",
      xp: 23000,
      requires: champion,
      note: "シーズンPvPでは通常マップでのPMCキルが対象です。",
      objectives: [goal("pmcs", "shoot", "任意のマップで PMC を倒す", [], 20)],
    },
    {
      id: fires,
      name: "Between Two Fires",
      trader: fence,
      min: 10,
      xp: 18500,
      location: customs,
      requires: conscience,
      excludes: [decisions, gift],
      note: branch,
      objectives: evidence("Fence"),
    },
    {
      id: decisions,
      name: "Decisions, Decisions",
      location: customs,
      requires: fires,
      activePrerequisite: true,
      excludes: [fires, gift],
      note: branch,
      objectives: evidence("Ref"),
    },
    {
      id: gift,
      name: "Surprise Gift",
      trader: lightkeeper,
      min: 35,
      xp: 25500,
      location: customs,
      requires: fires,
      activePrerequisite: true,
      excludes: [fires, decisions],
      note: branch + "Lightkeeperへのアクセスが必要です。",
      objectives: evidence("Lightkeeper"),
    },
    {
      id: "6a5ead1011ef8ccb6404a1c3",
      name: "Postponed Reward",
      min: 35,
      requires: gift,
      note: "Lightkeeperに証拠を渡した場合の後続候補です。",
      objectives: [
        {
          ...goal("medals", "giveItem", "Lega Medal を渡す", [], 5),
          items: ["6656560053eaaa7a23349c86"],
        },
      ],
    },
  ];
  return rows.map((t) => ({
    trader: ref,
    location: null,
    ...t,
    name: t.name + " [Season PvP]",
  }));
}
