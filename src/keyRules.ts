import type { Catalog, Objective, Task } from "./model";

// Reviewed door keys by English quest name (shared across modes). The feed
// assigns keys to individual objectives and describes AND / OR combinations.
// Keep those combinations intact. A new, unreviewed pair is a hint only.
// See docs/key-rules.md for sources and exceptions.
const reviewed: Record<string, string[]> = {
  "A Big Loss": ["5ad5cfbd86f7742c825d6104"], // OLI Log.
  "Against the Conscience - Part 1": ["664d4b0103ef2c61246afb56"], // Overseer
  Audiophile: ["63a39e1d234195315d4020bd"], // Skybridge 46-48
  "Background Check": ["5937ee6486f77408994ba448"], // Machinery
  "Ballet Lover": ["63a39e1d234195315d4020bd"], // Skybridge 46-48
  "Broadcast - Part 1": ["62987da96188c076bc0d8c51"], // OR
  "Broadcast - Part 4": ["63a3a93f8a56922e82001f5d"], // Aband.
  "Broadcast - Part 5": ["64ccc25f95763a1ae376e447"], // Chek. 13
  "Cargo X": ["5a145d4786f7744cbb6f4a12", "5a145d7b86f7744cbb6f4a13"], // E306 San, E308 San
  "Chemical - Part 2": ["5780cfa52459777dfb276eb1"], // Dorm 220
  "Chemistry Closet": ["5eff09cd30a7dc22fd1ddfed"], // San tape
  "Corporate Perks": ["6582dbe43a2e5248357dbe9a"], // Negotiations
  "Decisions, Decisions": ["664d4b0103ef2c61246afb56"], // Overseer
  "Delivery From the Past": ["5780d0532459777a5108b9a2"], // Director's
  "Disease History": ["5d947d4e86f774447b415895", "5d947d3886f774447b415893"], // RB-KSM, RB-SMP
  Dragnet: ["66acd6702b17692df20144c0"], // Polikhim
  Farming: ["5780d0532459777a5108b9a2"], // Director's
  "Following the Bread Crumbs": [
    "5c1e2d1f86f77431e9280bee",
    "5c1d0f4986f7744bb01837fa",
  ], // TGL WT, Black
  "Health Care Privacy - Part 2": ["5a13f46386f7741dd7384b04"], // W306 San
  "Health Care Privacy - Part 6": ["5448ba0b4bdc2d02308b456c"], // Factory
  "House Arrest": ["63a39f6e64283b5e9c56b289"], // Iron gate
  "House Arrest - Part 2": ["63a39fc0af870e651d58e6ae"], // Chek. 15
  "I Need More Power": ["5a13ef0686f7746e5a411744", "5a0ee34586f774023b6ee092"], // W219 San, W220 San
  Irresistible: ["5e42c83786f7742a021fdf3c"], // #21WS
  "Is This a Reference?": ["5448ba0b4bdc2d02308b456c"], // Factory
  "Keeper's Word": ["679bab714e9ca6b3d80586b4"], // Corpses
  "Missing Informant": ["6398fd8ad3de3849057f5128"], // Hideout
  "Operation Aquarius": ["5938603e86f77435642354f4"], // Dorm 206
  "Pets Won't Need It": ["64ccc246ff54fb38131acf29"], // X-ray
  Pharmacist: ["59387a4986f77401cc236e62"], // Dorm 114
  Provocation: [
    "5ad5d7d286f77450166e0a89",
    "5addaffe86f77470b455f900",
    "5e42c81886f7742a01529f57",
    "5e42c83786f7742a021fdf3c",
  ], // KIBA outer, KIBA inner, #11SR, #21WS
  "Reserve Expert": [
    "5d80c6c586f77440351beef1",
    "5d80cd1a86f77402aa362f42",
    "5d80ccac86f77470841ff452",
    "5d80ccdd86f77474f7575e02",
  ], // RB-OB, RB-ORB3, RB-ORB1, RB-ORB2
  "Revision - Reserve": ["5d9f1fa686f774726974a992"], // RB-ST
  "Shaking Up the Teller": ["5938504186f7740991483f30"], // Dorm 203
  "Shipment Tracking": ["6761a6f90575f25e020816a4"], // Company
  Snatch: ["5d9f1fa686f774726974a992"], // RB-ST
  Spotter: ["63a39e1d234195315d4020bd"], // Skybridge 46-48
  "Surplus Goods": ["5d9f1fa686f774726974a992"], // RB-ST
  "Surprise Gift": ["664d4b0103ef2c61246afb56"], // Overseer
  Surveillance: ["63a39c7964283b5e9c56b280"], // Conc sec.
  "Tarkov-Style Diplomacy": ["5a0eb6ac86f7743124037a28"], // Cottage
  "TerraGroup Employee": ["5efde6b4f5448336730dbd61"], // Keycard
  "The Door": ["64d4b23dc1b37504b41ac2b6"], // Rusted
  "The Extortionist": ["593962ca86f774068014d9af"], // Unknown
  "The Secret to Productivity": ["6582dbf0b8d7830efc45016f"], // Relax
  "Top Secret": ["62987c658081af308d7558c6"], // Radar
  "Watching You": ["63a39f08cd6db0635c197600"], // Pnwd 215
  "Wet Job - Part 5": ["5a0eee1486f77402aa773226"], // E328 San
  "Your Car Needs a Service": [
    "63a399193901f439517cafb6",
    "63a397d3af870e651d58e65b",
  ], // LexOs, LexOs sect.
};

// Only some quest item spawns are behind these doors.
const spawnKeys: Record<
  string,
  { id: string; condition: string; locations?: number }
> = {
  "Properties All Around": {
    id: "6582dc5740562727a654ebb1",
    locations: 6,
    condition:
      "2階左のオフィス内2か所はREAが必要です。1階左と2階右の4か所は鍵なしで探せます。",
  },
  "Beyond the Red Meat": {
    id: "64ccc1fe088064307e14a6f7",
    condition: "回収品がベルーガ3階の施錠された支配人室にある場合に必要です。",
  },
  "The Secret Recipe": {
    id: "64ccc206793ca11c8f450a38",
    condition: "回収品がTerraGroupの施錠された会議室にある場合に必要です。",
  },
};

const storyKeys: Record<string, string> = {
  "68ec664b7c14902b2619508d": "66acd6702b17692df20144c0", // The Unheard, Factory
  "68e2f41bf02c52291042a3aa": "68e96180901b9b10270f1eed", // Cult victim's apartment
  "68e2f43f658e1944967717d6": "68e96180901b9b10270f1eed",
  "68e2f412da3da7800550bcca": "68e96180901b9b10270f1eed",
  "68f10c6d450cc4e461d7d95b": "59136e1e86f774432f15d133", // Accidental Witness
  "68f117d2c52671056c769396": "68e960db934bf7b02d005dab",
  "68f3c48fd6712209faa7b385": "68e95f4fa4a577e907015787",
  "69bbfe405997a15939caf7c4": "69bb3f278af9f360ee010a7a", // Boreas, enter C-1
};
const marked: Record<string, string[]> = {
  customs: ["5780cf7f2459777de4559322"],
  "streets-of-tarkov": ["63a3a93f8a56922e82001f5d"],
  reserve: [
    "5d80c60f86f77440373c4ece",
    "5d80c62a86f7744036212b3f",
    "5ede7a8229445733cb4c18e2",
  ],
};

function reviewGoal(c: Catalog, name: string, o: Objective): Objective {
  const hint = (why: string, ids = o.keys.flat()): Objective => ({
    ...o,
    keys: [],
    keyHint: { ids, why },
  });
  const door = (id: string): Objective => ({ ...o, keys: [[id]] });
  if (o.optional) {
    if (name === "Shaking Up the Teller" && o.type === "visit")
      return hint("203号室の鍵を探す場合のみ", ["5780cf942459777df90dcb72"]);
    if (name === "Bad Rep Evidence" && o.type === "visit")
      return hint("小屋の鍵を探す場合のみ", ["5448ba0b4bdc2d02308b456c"]);
    if (name === "Ice Cream Cones" && o.type === "visit")
      return hint("弾倉をバンカーで探す場合のみ", ["591afe0186f77431bd616a11"]);
    return o.keys.length ? hint("任意目標") : o;
  }
  // A quest on a single map may have both a locked and an open objective.
  if (name === "Golden Swag" && ["findQuestItem", "plantItem"].includes(o.type))
    return door("593aa4be86f77457f56379f8");
  if (name === "Chemical - Part 1" && o.type === "findQuestItem")
    return { ...o, keys: [] }; // 220 is handed in, not used to open the train.
  if (
    name === "Vitamins" &&
    o.type === "findQuestItem" &&
    /Factory/i.test(o.en)
  ) {
    const shoreline = c.maps.find((m) => m.slug === "shoreline")?.id;
    return {
      ...o,
      keys: [],
      maps: o.maps.filter((id) => id !== shoreline),
      points: o.points.filter((p) => p.map !== shoreline),
    };
  }
  if (
    name === "Between Two Fires" &&
    ["visit", "findQuestItem"].includes(o.type)
  )
    return door("664d4b0103ef2c61246afb56");
  if (name === "Health Care Privacy - Part 6" && o.type === "plantQuestItem")
    return door("5efde6b4f5448336730dbd61");
  if (name === "Bad Rep Evidence" && o.type === "findQuestItem")
    return hint("窓から回収できるため任意", ["5938144586f77473c2087145"]);
  const spawn = spawnKeys[name];
  if (
    spawn &&
    o.type === "findQuestItem" &&
    o.keys.length === 1 &&
    o.keys[0].length === 1 &&
    o.keys[0][0] === spawn.id
  ) {
    const coverage =
      spawn.locations && o.points.length < spawn.locations
        ? `書類の候補全${spawn.locations}か所のうち、地図の座標は${o.points.length}か所分です。`
        : "";
    return { ...o, keyCondition: spawn.condition + coverage };
  }
  if (
    (name === "Saving the Mole" && o.type === "visit") ||
    o.id === "68ec56e7fdf6af65ee217461"
  )
    return {
      ...hint("隣室の窓から入る場合は不要", ["658199aa38c79576a2569e13"]),
      need: undefined,
    };
  if (storyKeys[o.id]) return { ...door(storyKeys[o.id]), need: undefined };
  if (o.id === "69bbfd1f4a8e7c1bc4896ea2")
    return {
      ...hint("次の入室時に必要", ["69bb3f278af9f360ee010a7a"]),
      need: undefined,
    };
  if (o.id === "68e3b6156e7f1964549c75d4") {
    // One marked room on any of these maps. Only show local choices for a raid.
    const routes = Object.fromEntries(
      c.maps
        .filter((m) => o.maps.includes(m.id) && marked[m.slug])
        .map((m) => [m.id, marked[m.slug]]),
    );
    return { ...o, keyRoutes: routes, keys: [], need: undefined };
  }
  if (o.keys.length) {
    const allowed = reviewed[name] ?? [];
    const confirmed = o.keys.filter((group) =>
      group.every((id) => allowed.includes(id)),
    );
    const unknown = o.keys.filter((group) => !confirmed.includes(group));
    if (unknown.length)
      return { ...hint("必須か要確認", unknown.flat()), keys: confirmed };
  }
  if (
    ["plantItem", "giveItem"].includes(o.type) &&
    o.items.length &&
    o.items.every((id) => c.items[id]?.key)
  )
    return { ...o, keyItem: true };
  return o;
}

// Apply to freshly fetched and cached catalogs alike, after seasonal additions.
// Task.neededKeys is a flattened index (including optional keys), never a
// second set of requirements. Only the remaining objectives can block a raid.
export function withKeyRules(c: Catalog): Catalog {
  const tasks = c.tasks.map((t): Task => {
    const name = t.en.replace(/ \[(?:PVP ZONE|PVE ZONE|Season PvP)\]$/i, "");
    const objectives = t.objectives.map((o) => reviewGoal(c, name, o));
    return { ...t, objectives };
  });
  return { ...c, tasks };
}
