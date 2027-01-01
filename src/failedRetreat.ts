import type { Catalog, Objective, Point, Task } from "./model";

// This Jaeger quest is shared by all three modes. Use its game ID so that
// published data takes over without changing the player's task status.
export const failedRetreat = "6afff81825e7cd0e1237ebb5";
const name = "The Guiding Hand - Failed Retreat";
export const jaeger = "5c0647fdd443bc2504c2d371";

export function withFailedRetreat(c: Catalog): Catalog {
  const id = failedRetreat,
    trader = jaeger;
  const map = c.maps.find((m) => m.slug === "reserve")?.id;
  if (
    !map ||
    !c.traders[trader] ||
    c.tasks.some(
      (t) =>
        t.id === id ||
        (t.trader === trader &&
          /guiding hand\s*[-–—]\s*failed retreat/i.test(t.en)),
    )
  )
    return c;

  const visit = (key: string, text: string, point: Point): Objective => ({
    id: key,
    text,
    en: text,
    type: "visit",
    count: 1,
    optional: false,
    maps: [map],
    points: [{ map, ...point }],
    items: [],
    fir: false,
    keys: [],
    weapons: [],
    wear: [],
    mods: [],
    avoid: [],
    hours: [],
  });
  const task: Task = {
    id,
    name,
    en: name,
    trader,
    location: map,
    story: false,
    announced: true,
    xp: 28000,
    wiki: "https://tarkovwiki.com/quests/the-guiding-hand-failed-retreat",
    kappa: false,
    min: 0,
    faction: "Any",
    req: [],
    traderReq: [
      { trader, requirementType: "level", compareMethod: ">=", value: 2 },
    ],
    unknown: ["Tourでの港への連絡など、受注条件はゲーム内で確認"],
    delay: 0,
    prestige: 0,
    excludes: [],
    keys: [],
    note: "Reserve北西、装甲列車の駅の先にあるフェンス付近を調査。Woodsへ移動する必要はありません。隣の警備兵舎2棟はそれぞれベッド付近まで入り、達成表示を確認してください。兵舎のピンは建物の目安で、ゲーム内の第1・第2との対応は未確認です。報酬は基本額275,000₽とCMS ×2。",
    objectives: [
      // Reserve transit 19 in json.tarkov.dev/maps. For the barracks use
      // building centers on Reserve.svg, not the locked rooms or an assumed
      // order of the game's 'first' and 'second' objective triggers.
      visit("transit", "Woodsへの移動地点を調査する", {
        x: 215.99,
        y: -6.34,
        z: -202.36,
      }),
      visit("trackside", "線路側の警備兵舎を調査する（建物の目安）", {
        x: 188,
        z: -214,
      }),
      visit("across", "向かいの警備兵舎を調査する（建物の目安）", {
        x: 157,
        z: -236,
      }),
    ],
  };
  return { ...c, tasks: [task, ...c.tasks] };
}
