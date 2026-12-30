// Small synthetic records matching the wire format; no downloaded game files.
const area = "sandbox";
const dorm206 = "5938603e86f77435642354f4";
const tasks = ["Shooting Cans", "Debut", "Saving the Mole"].map((name, i) => ({
  id: "sample" + i,
  normalizedName: name,
  name,
  wikiLink:
    i === 2
      ? "https://escapefromtarkov.fandom.com/wiki/Saving_the_Mole"
      : undefined,
  trader: "vendor",
  map: i === 1 ? null : area,
  minPlayerLevel: 1,
  otherRequirements: i === 2 ? [{ type: "dialogue", traders: ["vendor"] }] : [],
  objectives: [
    ...(i === 0 ? [{ id: "second", type: "visit", maps: [area] }] : []),
    {
      id: "obj" + i,
      description: "goal" + i,
      type: i === 0 ? "visit" : "mark",
      markerItem: i ? "beacon" : undefined,
      requiredKeys: i ? [["room"]] : [],
      maps: [area],
      zones: [
        {
          map: area,
          position: { x: 20 + i * 24, z: 25 + i * 18, y: i === 1 ? 1.5 : 7.6 },
        },
      ],
    },
    ...(i === 2
      ? [
          {
            id: "documents",
            type: "findQuestItem",
            questItem: "journal",
            description: "documents",
            maps: [area],
            possibleLocations: [
              {
                map: area,
                positions: [
                  { x: 75, z: 64, y: 7.3 },
                  { x: 76, z: 65, y: 7.5 },
                  { x: 75, z: 66, y: 7.2 },
                ],
              },
            ],
          },
        ]
      : []),
  ],
}));
const item = (id: string, types: string[] = []) => ({
  id,
  name: id,
  shortName: id,
  normalizedName: id,
  types,
});
const records: Record<string, unknown> = {
  tasks: {
    tasks: [
      ...tasks,
      {
        id: "aquarius",
        name: "Operation Aquarius",
        normalizedName: "Operation Aquarius",
        trader: "vendor",
        map: area,
        objectives: [
          {
            id: "water",
            type: "visit",
            maps: [area],
            requiredKeys: [[dorm206]],
          },
        ],
      },
    ],
    questItems: { journal: item("journal") },
  },
  traders: {
    vendor: { id: "vendor", name: "vendor", normalizedName: "Vendor" },
  },
  items: {
    items: {
      room: item("room", ["keys"]),
      [dorm206]: {
        ...item(dorm206, ["keys"]),
        shortName: "Dorm 206",
        name: "Dorm room 206 key",
      },
      beacon: item("beacon"),
      ammo: {
        ...item("test-ammo"),
        properties: {
          propertiesType: "ItemPropertiesAmmo",
          penetrationPower: 33,
          caliber: "CaliberTest",
          damage: 45,
        },
      },
    },
  },
  maps: {
    maps: [
      {
        id: area,
        name: "name",
        normalizedName: "ground-zero",
        extracts: [
          { name: "Exit", faction: "pmc", position: { x: 20, z: 10 } },
          { name: "Crossroads", faction: "scav", position: { x: 20, z: 10 } },
          { name: "Shared", faction: "shared", position: { x: 75, z: 14 } },
        ],
        locks: [{ key: "room", position: { x: 50, z: 30 } }],
      },
    ],
  },
  season: { id: "example", name: "example name" },
};
const translations: Record<string, unknown> = {
  season: { "example name": "Example Season" },
  maps: { name: "Ground Zero" },
  items: { "Dorm 206": "Dorm 206", "Dorm room 206 key": "Dorm room 206 key" },
  tasks: {
    goal0:
      "Streets of Tarkov で目的の建物を調べて友人のアパートの場所を確認する",
    goal1: "第一地点に設置",
    goal2: "第二地点に設置",
  },
};
export const geometry = [
  {
    normalizedName: "ground-zero",
    maps: [
      {
        bounds: [
          [0, 0],
          [100, 100],
        ],
        coordinateRotation: 0,
        svgPath: "https://assets.tarkov.dev/maps/svg/Test.svg",
        layers: [
          { name: "2F", svgLayer: "Upper", extents: [{ height: [5, 9] }] },
        ],
      },
    ],
  },
];
export const story = {
  story: {
    chapters: [
      {
        id: "test",
        name: "Test chapter",
        autoStart: true,
        objectives: [
          {
            id: "step",
            description: "Visit Ground Zero",
            maps: ["Ground Zero"],
          },
        ],
      },
    ],
  },
};
export const files: Record<string, unknown> = { ...records };
for (const k of Object.keys(records))
  for (const lang of ["en", "ja"])
    files[k + "_" + lang] = translations[k] || {};
export function response(path: string) {
  if (path.endsWith("Test.svg"))
    return {
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#334455"/><circle id="Upper" cx="20" cy="20" r="8" fill="#fff"/></svg>',
    };
  if (path.endsWith("maps.json"))
    return { json: path.includes("szepiz") ? story : geometry };
  const key = path.split("/").at(-1)!;
  if (!Object.hasOwn(files, key))
    throw Error("Unexpected test request " + path);
  return { json: { data: files[key] } };
}
