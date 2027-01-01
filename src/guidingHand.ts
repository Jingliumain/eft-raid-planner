import { earlyGoals } from "./early";
import { failedRetreat, jaeger, withFailedRetreat } from "./failedRetreat";
import type { Catalog, Objective, Point, Task } from "./model";
import { searchText } from "./search";

// Shared game IDs, independent of the current season. Keep the fallbacks
// out of IndexedDB so a partial data release can replace them one at a time.
const trails = "6afff81825e7cd0e1237ebbb";
const theMark = "6afff81825e7cd0e1237ebd3";
const dark = "6afff81825e7cd0e1237ebe4";
const blind = "6afff81825e7cd0e1237ebe3";
const skin = "6b15df609298d1d930024d69";
const invitation = "6afff81825e7cd0e1237ec0b";
const price = "6afff81825e7cd0e1237ec23";
const trump = "6afff81825e7cd0e1237ec46";
const dead = "6afff81825e7cd0e1237ebb0";
const followUps = new Set([price, trump, dead]);
const bunker = "end-of-the-line";
const knife = "6afee583485e0a6ca804e6bc";
const titles = new Map([
  [failedRetreat, "Failed Retreat"],
  [trails, "Trails"],
  [theMark, "The Mark"],
  [dark, "Master of The Dark"],
  [blind, "Blind Ones"],
  [skin, "In Beast's Skin"],
  [invitation, "Invitation"],
  [price, "Price of Scientific Discovery"],
  [trump, "Last Trump Card"],
  [dead, "Dead Land"],
]);
const prefix = "The Guiding Hand - ";
const names = new Map(
  [...titles].map(([id, title]) => [searchText(prefix + title), id]),
);

export function guidingStage(t: Task) {
  const id = t.previousId ?? t.id;
  if (!titles.has(id)) return;
  return followUps.has(id) ? "解放後" : "新マップ解放";
}

export function guidingKeywords(t: Task) {
  const stage = guidingStage(t);
  return stage ? "新マップ End of the Line EOTL " + stage : "";
}

export function withGuidingHand(raw: Catalog): Catalog {
  const c = withFailedRetreat(raw);
  if (!c.traders[jaeger]) return c;
  const { goal, idFor } = earlyGoals(c);
  const present = new Map<string, Task>();
  const tasks = c.tasks.map((task) => {
    const id = titles.has(task.id)
      ? task.id
      : task.trader === jaeger &&
        names.get(
          searchText(
            task.en
              .replace(/ \[(?:PVP ZONE|PVE ZONE|Season PvP)\]$/i, "")
              .replaceAll("’", "'"),
          ),
        );
    if (!id) return task;
    present.set(id, task);
    return id === task.id ? task : { ...task, previousId: id };
  });
  const resolve = (id: string) => present.get(id)?.id ?? id;
  const extra: Task[] = [];
  function add(
    id: string,
    previous: string,
    note: string,
    objectives: Objective[],
  ) {
    if (present.has(id)) return;
    const name = prefix + titles.get(id);
    const followUp = followUps.has(id);
    const slug = name
      .toLowerCase()
      .replaceAll("'", "")
      .replace(/\s*-\s*|\s+/g, "-");
    extra.push({
      id,
      name,
      en: name,
      trader: jaeger,
      story: false,
      kappa: false,
      min: 0,
      faction: "Any",
      announced: true,
      note,
      objectives,
      xp: id === skin ? 0 : followUp || id === invitation ? 65000 : 28000,
      wiki:
        id === dead
          ? "https://tarkov.help/en/quest/" + slug
          : "https://tarkovwiki.com/quests/" + slug,
      location: followUp ? idFor(bunker) : null,
      req: [{ task: resolve(previous), status: ["complete"] }],
      traderReq: followUp
        ? []
        : [
            {
              trader: jaeger,
              requirementType: "level",
              compareMethod: ">=",
              value: 2,
            },
          ],
      unknown: [],
      delay: 0,
      prestige: 0,
      excludes: [],
      keys: [],
    });
  }

  // A shoot goal without a map means "anywhere". Never broaden a missing
  // map in a partial offline catalog into an unrestricted kill objective.
  const has = (...slugs: string[]) => slugs.every(idFor);
  // Positions from json.tarkov.dev maps are transit / extraction landmarks,
  // not the bodies or the planting triggers. See README for the guides.
  function landmark(
    slug: string,
    text: string,
    position: Point,
    plant = false,
  ): Objective {
    const o = goal(slug, plant ? "plantItem" : "visit", text, [slug], 1);
    o.points = [
      {
        map: o.maps[0],
        ...position,
        landmark: plant
          ? "最寄りの脱出地点（設置場所の目安）"
          : "移動地点（遺体の位置の目安）",
      },
    ];
    if (plant) {
      if (c.items[knife]) o.items = [knife];
      else o.need = "Killer's knife";
    }
    return o;
  }
  if (has("lighthouse", "woods", "customs"))
    add(
      trails,
      failedRetreat,
      "移動地点の近くで、背中にナイフが刺さった白い服の遺体を探します。メモを拾って必ず開いてください。未達成ならハンドブックのメモから読み直します。マップ移動は不要です。",
      [
        landmark(
          "lighthouse",
          "Lighthouse → Shoreline 移動地点で、緑のトレーラー裏の岩場にある遺体のメモを読む",
          { x: -338.35, y: 17.54, z: -165.53 },
        ),
        landmark(
          "woods",
          "Woods → Lighthouse 移動地点で、テント近くの倒木にもたれた遺体のメモを読む",
          { x: 496.04, y: -16.73, z: 348.29 },
        ),
        landmark(
          "customs",
          "Customs → Reserve 移動地点で、緑のドラム缶がある大木の右側の遺体のメモを読む",
          { x: 650.64, y: 1.59, z: 124.94 },
        ),
      ],
    );
  if (has("lighthouse", "reserve", "shoreline"))
    add(
      theMark,
      trails,
      "受注後にJaegerの交換を確認。Killer's knife を各マップに1本ずつ持ち込みます。ピンは最寄りの脱出地点です。そこで脱出する必要はありません。",
      [
        landmark(
          "lighthouse",
          "Mountain Pass の土のうに Killer's knife を隠す",
          { x: -188.51, y: 41.31, z: -64.49 },
          true,
        ),
        landmark(
          "reserve",
          "Cliff Descent の赤い砂箱に Killer's knife を隠す",
          { x: -9.24, y: 20.93, z: 208.43 },
          true,
        ),
        landmark(
          "shoreline",
          "Climber's Trail の小川を渡った先のトウヒの下に Killer's knife を隠す",
          { x: -214.3, y: -1, z: -361.8 },
          true,
        ),
      ],
    );
  const nightMaps = ["Woods", "Interchange", "Lighthouse", "Customs"];
  if (has(...nightMaps.map((m) => m.toLowerCase())))
    add(
      dark,
      trails,
      "レイド内の時刻で22時から翌朝6時まで。4マップで各3人、対象の種類は問いません。",
      nightMaps.map((name) => {
        const slug = name.toLowerCase();
        return {
          ...goal(slug, "shoot", name + " で22時〜翌6時に敵を倒す", [slug], 3),
          hours: [22, 23, 0, 1, 2, 3, 4, 5],
        };
      }),
    );
  if (has("woods", "lighthouse", "reserve"))
    add(
      blind,
      trails,
      "対象3マップの合計です。2人目を倒す前に死亡した場合は、ゲーム内の失敗・再受注を確認し、達成数を手動で戻してください。",
      [
        goal(
          "pmc",
          "shoot",
          "Woods・Lighthouse・Reserve で死亡せずにPMCを合計2人倒す",
          ["woods", "lighthouse", "reserve"],
          2,
        ),
      ],
    );
  const trials = [theMark, dark, blind];
  if (trials.every((id) => present.has(id) || extra.some((t) => t.id === id)))
    add(
      skin,
      trails,
      "Trails の後に並行して進められる3つの試練です。全て完了したらこのタスクもJaegerに報告し、Invitation を受注して Woods から End of the Line へ向かいます。",
      trials.map((id) => ({
        ...goal(id, "taskStatus", titles.get(id)!, [], 1),
        completeTask: resolve(id),
      })),
    );

  if (has("woods", bunker)) {
    const inside = (id: string, text: string, type = "visit", count = 1) =>
      goal(id, type, text, [bunker], count);
    const give = (id: string, text: string) =>
      goal(id, "giveQuestItem", text, [], 1);
    const entry = goal(
      "transit",
      "visit",
      "Woods のバンカーから End of the Line に移動する（2地点のどちらか）",
      ["woods"],
      1,
    );
    const recorder = "Audio recorder（録音の再生用）";
    entry.need = recorder;
    entry.points = [
      {
        map: entry.maps[0],
        x: -268.23,
        y: 7.99,
        z: -411.44,
        landmark: "バンカー側の入口",
      },
      {
        map: entry.maps[0],
        x: -156.91,
        y: 52.81,
        z: -271.65,
        landmark: "岩山側の入口",
      },
    ];
    add(
      invitation,
      skin,
      "Woods のバンカーか岩山の裏手の扉から移動します。録音を聴くために Audio recorder を用意。報告後は Tunnel map を持ってマップ選択画面から直接出撃できます。",
      [
        entry,
        inside(
          "boris",
          "駅の緑のタンク車の横から白い人型の印をたどり、Boris を見つける",
        ),
        {
          ...inside(
            "tape",
            "Boris の遺体近くのパレットで最後の録音を見つけて聴く",
          ),
          need: recorder,
        },
        inside(
          "report",
          "駅の管制室で倒れた机の下から Rostekhnadzor の報告書を回収する",
          "findQuestItem",
        ),
        give("submit-report", "報告書をJaegerに渡す"),
        inside(
          "data",
          "管制室のドア右側の棚から TerraGroup の資料を回収する",
          "findQuestItem",
        ),
        give("submit-data", "資料をJaegerに渡す"),
        { ...inside("prison", "捕虜の収容室を調べる"), optional: true },
        { ...inside("torture", "拷問室を調べる"), optional: true },
        {
          ...inside("tunnel", "Tunnel map を見つける", "findItem"),
          optional: true,
          items: ["6b0845d2e75ad38c4d093c41"],
        },
      ],
    );
    add(
      price,
      invitation,
      "駅の赤い階段を上がって研究所へ。手術室では割れた窓の先に白衣の遺体があります。手掛かりは持ち帰り、報告時に確認してください。",
      [
        inside("followers", "Povodyr の取り巻きを倒す", "shoot", 5),
        inside("lobby", "研究所のロビーを調べる（TerraGroup のロゴが目印）"),
        inside("checkpoint", "研究所の検問所を調べる"),
        inside("surgery", "研究所の手術室を調べる"),
        inside(
          "clue",
          "手術室で白衣の遺体の手元から書類の手掛かりを回収する",
          "findQuestItem",
        ),
        give("submit-clue", "書類の手掛かりをJaegerに渡す"),
      ],
    );
    add(
      trump,
      price,
      "原子炉前のホールに到着したら、室内にある文書を拾って開きます。",
      [
        inside("lobby", "原子炉へ続くホールを見つける"),
        inside("search", "ホールを捜索し、文書を読む"),
      ],
    );
    add(
      dead,
      trump,
      "エレベーターと換気シャフトの両方を調査します。換気シャフトは配管を足場にして下り、ケースを回収して生還します。",
      [
        inside("elevator", "エレベーターシャフトを調べる"),
        inside("vent", "換気シャフトを調べる"),
        inside(
          "case",
          "NODE-3 の研究報告書が入ったケースを回収する",
          "findQuestItem",
        ),
        give("submit-case", "ケースをJaegerに渡す"),
      ],
    );
  }
  const first = tasks[0]?.id === failedRetreat ? 1 : 0;
  return {
    ...c,
    tasks: [...tasks.slice(0, first), ...extra, ...tasks.slice(first)],
  };
}
