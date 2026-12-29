import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { floorImage, FloorMaps } from "./FloorMaps";
import { floors, locateFloor, nearbyCandidates, spread } from "./floors";
import { layoutExitLabels } from "./exitLabels";
import { external } from "./data";
import { exitDetails } from "./extracts";
import { restrictedExits, untarSeason } from "./season";
import {
  type Entry,
  type Area,
  type Catalog,
  type Point,
  remaining,
} from "./model";
import { useStore } from "./store";
import { AccessBadge, GoalKeys } from "./Keys";
import {
  ExternalLink,
  LocateFixed,
  Layers,
  ArrowUpRight,
  Maximize,
  Minimize,
  ListChecks,
  X,
} from "lucide-react";

type Exit = ReturnType<typeof exitDetails>[number];
type Pin = Point & {
  taskId: string;
  title: string;
  goal: string;
  goalId: string;
  pickup: boolean;
  index: number;
  level?: string;
};

// Leaflet positions the centre of the tooltip on the marker. Move it above
// or below the pin without panning the map or overflowing the compact map.
function placeTip(map: L.Map, tooltip: L.Tooltip) {
  const box = tooltip.getElement();
  const position = tooltip.getLatLng();
  if (!box || !position) return;
  const { x, y } = map.latLngToContainerPoint(position);
  const size = map.getSize();
  const rail = map
    .getContainer()
    .parentElement?.querySelector<HTMLElement>(".floor-rail");
  const side = rail && rail.offsetHeight > rail.offsetWidth;
  const width = size.x - (side ? 66 : 0);
  const height = size.y - (rail && !side ? 78 : 20);
  const w = box.offsetWidth,
    h = box.offsetHeight;
  const clamp = (v: number, limit: number) =>
    Math.max(8, Math.min(v, limit - 8));
  const left = clamp(x - w / 2, width - w);
  const top = clamp(y >= h + 28 ? y - h - 20 : y + 20, height - h);
  box.style.translate = left - x + w / 2 + "px " + (top - y + h / 2) + "px";
}
function pinText(
  title: string,
  detail?: string,
  height?: number,
  floor?: string,
  task?: { open: () => void; wiki: string },
) {
  const box = document.createElement("div");
  const heading = document.createElement("strong");
  if (task) {
    const link = document.createElement("button");
    link.type = "button";
    link.className = "pin-title";
    link.textContent = title;
    link.title = "タスクの詳細を開く";
    link.setAttribute("aria-label", title + " の詳細");
    link.onclick = task.open;
    heading.append(link);
    if (task.wiki) {
      const wiki = document.createElement("button");
      wiki.type = "button";
      wiki.className = "pin-wiki";
      wiki.textContent = "Wiki ↗";
      wiki.setAttribute("aria-label", title + " のWikiを開く");
      wiki.onclick = () => external(task.wiki);
      heading.append(wiki);
    }
  } else heading.textContent = title;
  box.append(heading);
  if (detail) {
    const description = document.createElement("div");
    description.textContent = detail;
    box.append(description);
  }
  if (floor || Number.isFinite(height)) {
    const note = document.createElement("small");
    note.textContent = [
      floor,
      Number.isFinite(height) ? "高さ " + height!.toFixed(1) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    box.append(note);
  }
  return box;
}
const colors = [
  "#ffd181",
  "#8de5ff",
  "#b5f094",
  "#c5a3ff",
  "#ff9890",
  "#ffaddd",
];

function markerBody(
  value: string,
  size: number,
  color: string,
  floor?: string,
) {
  const body = document.createElement("b");
  body.style.width = body.style.height = size + "px";
  body.style.backgroundColor = color;
  body.textContent = value;
  if (floor) {
    const badge = document.createElement("span");
    badge.className = "pin-floor";
    badge.textContent = floor;
    body.append(badge);
  }
  return body;
}

export function MapView({
  area,
  entries,
  c,
  controls,
  compact = false,
}: {
  area: Area;
  entries: Entry[];
  c: Catalog;
  controls?: React.ReactNode;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    reset = useRef<() => void>(() => {});
  const [floor, setFloor] = useState(""),
    [doors, setDoors] = useState(false),
    [exits, setExits] = useState(!compact),
    [scavMap, setScavMap] = useState(""),
    [names, setNames] = useState(true),
    [groupNearby, setGroupNearby] = useState(true),
    [route, setRoute] = useState(true),
    [msg, setMsg] = useState("");
  const atlas = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [compare, setCompare] = useState(false);
  const { plan, p, choose, openTask } = useStore();
  const [tasksOpen, setTasksOpen] = useState(
    () =>
      !compact &&
      plan.candidates.length > 0 &&
      window.matchMedia("(min-width: 1280px)").matches,
  );
  const openTasks = useRef<HTMLButtonElement>(null);
  const closeTasks = useRef<HTMLButtonElement>(null);
  function dismissTasks() {
    setTasksOpen(false);
    requestAnimationFrame(() =>
      openTasks.current?.focus({ preventScroll: true }),
    );
  }
  useEffect(() => {
    if (!tasksOpen) return;
    closeTasks.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]"))
        dismissTasks();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [tasksOpen]);
  const [frame, setFrame] = useState<L.LatLngBounds>();
  const g = area.geometry;
  const levels = useMemo(() => floors(g, area.slug), [g, area.slug]);
  const chosen = levels.find((f) => f.id === floor);
  const background = chosen?.svg;
  const showFloors = !compact && levels.length > 0;
  const data = useMemo(() => {
    const points: Pin[] = [];
    entries.forEach(({ task, goals }, index) =>
      goals.forEach((o) => {
        for (const p of o.points.filter((p) => p.map === area.id)) {
          if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
          const level = locateFloor(levels, p)?.id;
          if (
            !points.some(
              (a) =>
                a.index === index &&
                a.goalId === o.id &&
                a.x === p.x &&
                a.z === p.z &&
                a.y === p.y,
            )
          )
            points.push({
              ...p,
              taskId: task.id,
              title: task.name,
              goal: o.text,
              goalId: o.id,
              pickup: o.type === "findQuestItem" || o.type === "findItem",
              index,
              level,
            });
        }
      }),
    );
    const ordered: Pin[] = [];
    while (points.length) {
      const last = ordered.at(-1);
      if (last)
        points.sort(
          (a, b) =>
            Math.hypot(a.x - last.x, a.z - last.z) -
            Math.hypot(b.x - last.x, b.z - last.z),
        );
      ordered.push(points.shift()!);
    }
    return ordered;
  }, [entries, area, levels]);
  const pointsKey = JSON.stringify(data);
  const nearby = useMemo(() => nearbyCandidates(data), [data]);
  useEffect(() => {
    setFloor("");
    setCompare(false);
    setScavMap("");
  }, [area.id]);
  const mapRef = useRef<L.Map | null>(null);
  const { xy, bounds } = useMemo(() => {
    const theta = ((g?.coordinateRotation || 0) * Math.PI) / 180;
    const xy = ({ x, z }: Point): L.LatLngTuple => [
      x * Math.sin(theta) + z * Math.cos(theta),
      x * Math.cos(theta) - z * Math.sin(theta),
    ];
    const bounds = L.latLngBounds(
      (
        g?.bounds || [
          [800, -800],
          [-800, 800],
        ]
      ).map(([x, z]) => xy({ x, z })),
    );
    return { xy, bounds };
  }, [g]);
  const exitPins = useRef(new Map<Exit, L.Marker>());
  const season = c.season === untarSeason;
  const { normal, scav } = useMemo(() => {
    const normal: Exit[] = [],
      scav: Exit[] = [];
    for (const e of exitDetails(area, c)) {
      const p = e.position;
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.z) ||
        (g?.svgPath && !bounds.pad(0.03).contains(xy(p)))
      )
        continue;
      const list = e.faction === "scav" ? scav : normal;
      if (
        list.some(
          (other) =>
            other.name === e.name &&
            Math.hypot(other.position.x - p.x, other.position.z - p.z) < 3 &&
            locateFloor(levels, other.position) === locateFloor(levels, p),
        )
      )
        continue;
      list.push(e);
    }
    const byName = (a: Exit, b: Exit) => a.name.localeCompare(b.name, "en");
    return { normal: normal.sort(byName), scav: scav.sort(byName) };
  }, [area, c, g, bounds, xy, levels]);
  const showScav = season && scavMap === area.id && scav.length > 0;
  const candidates = showScav ? scav : normal;
  function fitView(map: L.Map) {
    const narrow = map.getSize().x <= 610;
    map.fitBounds(
      bounds,
      compact
        ? { padding: [12, 12], animate: false }
        : {
            paddingTopLeft: [12, 50],
            paddingBottomRight: [
              showFloors && !narrow ? 58 : 12,
              showFloors && narrow ? 92 : 38,
            ],
            animate: false,
          },
    );
  }
  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, {
      crs: L.CRS.Simple,
      minZoom: -5,
      maxZoom: 6,
      zoomSnap: 0.05,
      zoomControl: !compact,
      attributionControl: false,
      scrollWheelZoom: !compact,
    });

    mapRef.current = map;
    let activeTip: L.Tooltip | undefined;
    let popup: L.Popup | undefined;
    map.on("tooltipopen", ({ tooltip }) => {
      activeTip = tooltip;
      placeTip(map, tooltip);
    });
    map.on("tooltipclose", ({ tooltip }) => {
      if (activeTip === tooltip) activeTip = undefined;
    });
    map.on("popupopen", (e) => {
      popup = e.popup;
      activeTip?.close();
    });
    map.on("popupclose", () => {
      popup = undefined;
    });
    map.on("moveend", () => {
      if (activeTip) placeTip(map, activeTip);
    });
    let overviewZoom: number;
    const fit = () => {
      fitView(map);
      overviewZoom = map.getZoom();
    };
    const fullscreenChanged = () =>
      setFull(document.fullscreenElement === atlas.current);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    reset.current = fit;
    fit();
    const ro = new ResizeObserver(() => {
      const refit =
        map.getZoom() === overviewZoom &&
        !popup &&
        !map
          .getSize()
          .equals(L.point(ref.current!.clientWidth, ref.current!.clientHeight));
      map.invalidateSize({ animate: false });
      if (refit) fit();
      popup?.update();
    });
    ro.observe(ref.current);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // Only navigating to another map should reset the viewport.
  }, [area.id, compact]);
  useEffect(() => {
    const map = mapRef.current!;
    reset.current = () => fitView(map);
    const images = L.layerGroup().addTo(map);
    let alive = true,
      blob = "";
    setMsg(g?.svgPath ? "地図を取得中…" : "背景未対応 · 位置の概略のみ");
    if (g?.svgPath)
      void (async () => {
        try {
          const url = await floorImage(g.svgPath!, levels, background);
          if (!alive) {
            URL.revokeObjectURL(url);
            return;
          }
          blob = url;
          L.imageOverlay(blob, bounds)
            .on("load", () => {
              if (alive) setMsg("");
            })
            .on("error", () => {
              if (alive) setMsg("地図の表示に失敗");
            })
            .addTo(images);
        } catch {
          if (alive) setMsg("背景を取得できません · 地点のみ表示");
        }
      })();
    return () => {
      alive = false;
      images.remove();
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [area.id, compact, g, bounds, levels, background]);
  const comparing = showFloors && compare;
  useEffect(() => {
    if (!comparing) return;
    const map = mapRef.current!;
    const box = L.rectangle(map.getBounds(), {
      color: "#fff3cb",
      weight: 1.5,
      dashArray: "4 5",
      fill: false,
      interactive: false,
    }).addTo(map);
    const update = () => {
      const center = map.getCenter();
      const extent = map.getBounds();
      const half = Math.min(
        50,
        (extent.getEast() - extent.getWest()) * 0.4,
        (extent.getNorth() - extent.getSouth()) * 0.5,
      );
      const next = L.latLngBounds(
        [center.lat - half * 0.6, center.lng - half],
        [center.lat + half * 0.6, center.lng + half],
      );
      setFrame(next);
      box.setBounds(next);
    };
    update();
    map.on("moveend resize", update);
    return () => {
      map.off("moveend resize", update);
      box.remove();
    };
  }, [comparing, area.id]);

  const filterPins = useRef<(level: string, focus?: number) => void>(() => {});
  useEffect(() => {
    const map = mapRef.current!;
    const pins = L.layerGroup().addTo(map);
    const lines = L.layerGroup().addTo(map);
    const markers: {
      marker: L.Marker;
      location: L.LatLng;
      level?: string;
      number?: number;
      color: string;
    }[] = [];
    let selected = floor;
    // A player may need every item in a room, not just one alternative spawn.
    const pickupNotes = new Map<number, string>();
    const bundles = (groupNearby ? nearby : []).map((numbers) => {
      const goals = new Map<string, string>();
      for (const n of numbers) {
        const pin = data[n - 1];
        goals.set(pin.goalId, pin.goal);
      }
      const multiple = goals.size > 1;
      const count = multiple
        ? "回収目標" + goals.size + "件"
        : "候補" + numbers.length + "か所";
      const label = count + "（" + numbers.join("、") + "）";
      if (multiple) for (const n of numbers) pickupNotes.set(n, label);
      return {
        numbers,
        label: label + "を拡大",
        badge: multiple ? goals.size + "件" : "×" + numbers.length,
        summary: [...goals.values()].join(" / "),
      };
    });
    function popupPadding() {
      const width = map.getSize().x;
      // On small maps the task drawer button sits in a second row.
      return {
        autoPanPaddingTopLeft: L.point(
          10,
          compact ? 12 : width <= 375 ? 96 : 80,
        ),
        autoPanPaddingBottomRight: !showFloors
          ? L.point(10, 24)
          : width <= 610
            ? L.point(10, 88)
            : L.point(72, 24),
      };
    }
    function dot(
      p: Point,
      color: string,
      title: string,
      value: string,
      size: number,
      detail?: string,
      number?: number,
      exit?: Exit,
    ) {
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.z) ||
        (!exit && g?.svgPath && !bounds.pad(0.025).contains(xy(p)))
      )
        return;
      const level = locateFloor(levels, p);
      const note = levels.length
        ? level
          ? level.label + "（推定）"
          : "階不明"
        : "";
      const goal = number ? data[number - 1] : undefined;
      const content = (interactive = false) =>
        pinText(
          title,
          detail,
          goal ? p.y : undefined,
          [note, number && pickupNotes.get(number)].filter(Boolean).join(" · "),
          interactive && goal
            ? {
                open: () => openTask(goal.taskId),
                wiki: entries[goal.index].task.wiki,
              }
            : undefined,
        );
      const body = markerBody(
        value,
        size,
        color,
        number && !compact ? level?.label : undefined,
      );
      if (exit) {
        const label = document.createElement("span");
        label.className = "exit-name" + (exit.recent ? " recent" : "");
        label.textContent = title;
        body.append(label);
      }
      const icon = L.divIcon({
        className: exit ? "pin exit-pin" : number ? "pin goal-pin" : "pin",
        html: body,
        iconSize: [size, size],
      });
      const location = L.latLng(xy(p));
      const marker = L.marker(location, {
        icon,
        zIndexOffset: exit ? 2000 : size * 100,
      })
        .bindTooltip(content(), {
          className: "pin-info",
          direction: "center",
          opacity: 1,
        })
        .bindPopup(content(true), {
          className: "pin-info",
          minWidth: 165,
          maxWidth: 410,
          maxHeight: compact ? 148 : 265,
          ...popupPadding(),
          offset: [0, -8],
        });
      marker.on("add", () => {
        marker
          .getElement()
          ?.setAttribute(
            "aria-label",
            [title, detail, note].filter(Boolean).join(" · "),
          );
      });
      marker.on("popupopen", () => {
        marker.closeTooltip();
        if (!compact && !selected && level) setFloor(level.id);
      });
      marker.on("tooltipopen", () => {
        if (marker.isPopupOpen()) marker.closeTooltip();
      });
      if (exit) exitPins.current.set(exit, marker);
      markers.push({ marker, location, level: level?.id, number, color });
    }
    if (exits)
      for (const e of candidates) {
        const faction =
          e.faction === "pmc"
            ? "PMC"
            : e.faction === "shared"
              ? "PMC・Scav共通"
              : e.faction === "scav"
                ? "Scav / Friend’s Extract 候補"
                : "対象不明";
        dot(
          e.position,
          e.faction === "scav" ? "#cfb3ff" : "#5cf1be",
          e.name,
          "",
          28,
          [e.recent ? "追加候補" : "脱出候補", faction, e.info]
            .filter(Boolean)
            .join(" · "),
          undefined,
          e,
        );
      }
    if (doors)
      for (const e of area.locks)
        dot(
          e.position,
          "#f0f3f4",
          c.items[e.key]?.name || "鍵の名前不明",
          "K",
          16,
          "施錠扉 · 必要な鍵",
        );
    data.forEach((p, i) =>
      dot(
        p,
        colors[p.index % colors.length],
        p.title,
        String(i + 1),
        26,
        p.goal,
        i + 1,
      ),
    );

    // A group sits at its first real candidate. Keep the individual markers
    // and their original route numbers for zoom, floor changes and list links.
    const byNumber = new Map(markers.map((m) => [m.number, m]));
    let expanded: number[] | undefined;
    const groups = bundles.flatMap(({ numbers, label, badge, summary }) => {
      const members = numbers.flatMap((n) => byNumber.get(n) ?? []);
      if (members.length !== numbers.length) return [];
      const first = members[0];
      const pin = data[numbers[0] - 1];
      const bounds = L.latLngBounds(members.map((m) => m.location));
      const span = Math.max(
        bounds.getEast() - bounds.getWest(),
        bounds.getNorth() - bounds.getSouth(),
      );
      const level = levels.find((f) => f.id === first.level)?.label;
      const body = markerBody(
        String(numbers[0]),
        28,
        first.color,
        compact ? undefined : level,
      );
      const count = document.createElement("span");
      count.className = "pin-count";
      count.textContent = badge;
      body.append(count);
      const marker = L.marker(first.location, {
        icon: L.divIcon({
          className: "pin goal-pin goal-group",
          html: body,
          iconSize: [28, 28],
        }),
        zIndexOffset: 2800,
      }).bindTooltip(
        pinText(
          pin.title,
          summary,
          undefined,
          [level, label].filter(Boolean).join(" · "),
        ),
        {
          className: "pin-info",
          direction: "center",
          opacity: 1,
        },
      );
      marker.on("add", () =>
        marker
          .getElement()
          ?.setAttribute(
            "aria-label",
            [pin.title, summary, level, label].filter(Boolean).join(" · "),
          ),
      );
      const expand = () => {
        map.closePopup();
        expanded = numbers;
        const zoom = Math.min(
          map.getMaxZoom(),
          Math.max(map.getZoom(), Math.log2(130 / span)),
        );
        map.setView(bounds.getCenter(), zoom, { animate: false });
        // Anchor the popup above the highest candidate, leaving the others visible.
        const top = members.reduce((a, b) =>
          a.location.lat >= b.location.lat ? a : b,
        );
        draw(selected, top.number);
      };
      marker.on("click", expand);
      marker.on("keypress", (e) => {
        if (e.originalEvent.key === "Enter") expand();
      });
      return [{ numbers, span, pin: { ...first, marker } }];
    });

    const placeNames = () => {
      if (exits) layoutExitLabels(map.getContainer());
    };
    // Keep the selected marker and its open popup alive across floor changes.
    const draw = (id: string, focus?: number) => {
      selected = id;
      lines.clearLayers();
      const collapsed = new Map<number, (typeof markers)[number]>();
      for (const { numbers, span, pin } of groups) {
        if (focus && numbers.includes(focus)) expanded = numbers;
        if (
          expanded !== numbers &&
          span * map.getZoomScale(map.getZoom(), 0) <= 42
        ) {
          for (const n of numbers) collapsed.set(n, pin);
        } else if (pins.hasLayer(pin.marker)) pins.removeLayer(pin.marker);
      }
      const goals: typeof markers = [];
      for (const m of markers) {
        const { marker, level, number } = m;
        const visible = !id || !level || level === id;
        const group = number && collapsed.get(number);
        if ((!visible || group) && pins.hasLayer(marker))
          pins.removeLayer(marker);
        if (!visible) {
          if (group && pins.hasLayer(group.marker))
            pins.removeLayer(group.marker);
          continue;
        }
        if (!number) {
          if (!pins.hasLayer(marker)) pins.addLayer(marker);
        } else if (!group) goals.push(m);
        else if (group.number === number) goals.push(group);
      }
      const anchors = goals.map((m) => map.latLngToLayerPoint(m.location));
      const occupied = Array.from(exitPins.current.values())
        .filter((marker) => pins.hasLayer(marker))
        .map((marker) => map.latLngToLayerPoint(marker.getLatLng()));
      const positions = spread(
        anchors,
        collapsed.size ? 38 : 31,
        occupied,
        showFloors && !id ? 16 : 0,
      );
      if (route && goals.length > 1)
        L.polyline(
          goals.map((m) => m.location),
          { color: "#ffe9be", weight: 2, dashArray: "5 6", interactive: false },
        ).addTo(lines);
      goals.forEach(({ marker, location, color, number }, i) => {
        const point = positions[i];
        if (!pins.hasLayer(marker)) pins.addLayer(marker);
        const moved = point !== anchors[i];
        const pos = moved
          ? map.layerPointToLatLng([point.x, point.y])
          : location;
        if (moved) {
          L.polyline([location, pos], {
            color,
            weight: 2,
            interactive: false,
          }).addTo(lines);
          L.circleMarker(location, {
            color: "#10171a",
            fillColor: color,
            fillOpacity: 1,
            radius: 4,
            weight: 1.5,
            interactive: false,
          }).addTo(lines);
        }
        if (!marker.getLatLng().equals(pos)) marker.setLatLng(pos);
        if (focus === number) marker.openPopup();
      });
      placeNames();
    };
    filterPins.current = draw;
    draw(selected);
    let zoom = map.getZoom();
    const reposition = () => {
      if (map.getZoom() < zoom) expanded = undefined;
      zoom = map.getZoom();
      draw(selected);
    };
    const resized = () => {
      const padding = popupPadding();
      for (const { marker } of markers)
        Object.assign(marker.getPopup()!.options, padding);
    };
    map.on("moveend resize", placeNames);
    map.on("resize", resized);
    map.on("zoomend", reposition);
    return () => {
      map.off("moveend resize", placeNames);
      exitPins.current.clear();
      map.off("resize", resized);
      map.off("zoomend", reposition);
      lines.remove();
      pins.remove();
      filterPins.current = () => {};
    };
  }, [
    area,
    pointsKey,
    groupNearby,
    openTask,
    doors,
    exits,
    route,
    compact,
    c,
    bounds,
    xy,
    levels,
    candidates,
  ]);
  useEffect(() => {
    filterPins.current(floor);
  }, [floor]);
  useEffect(() => {
    if (exits && names && ref.current) layoutExitLabels(ref.current);
  }, [exits, names, msg, compare]);
  function focusPoint(p: Point, number?: number) {
    const id = locateFloor(levels, p)?.id || "";
    const map = mapRef.current!;
    map.getContainer().scrollIntoView({ block: "center" });
    map.setView(xy(p), Math.max(3, map.getZoom()), { animate: false });
    setFloor(id);
    filterPins.current(id, number);
  }
  // Only sort the drawer. Pins, route numbers and colours use the original indices.
  const pinIndices = new Map(entries.map(({ task }, i) => [task.id, i]));
  const drawerTasks = tasksOpen
    ? [...plan.candidates].sort(
        (a, b) =>
          Number(pinIndices.has(b.task.id)) - Number(pinIndices.has(a.task.id)),
      )
    : [];
  const otherTasks = tasksOpen
    ? c.tasks.filter(
        (t) =>
          p.status[t.id] === "active" &&
          !plan.candidates.some((e) => e.task.id === t.id),
      )
    : [];
  return (
    <div className={"mapwrap " + (compact ? "small" : "")}>
      {!compact && (
        <div className="row wrap map-tools">
          {controls}
          {(
            [
              [exits, setExits, "脱出候補"],
              [names && exits, setNames, "脱出地点名", !exits],
              [doors, setDoors, "鍵の場所"],
              [route, setRoute, "巡回順"],
            ] as const
          ).map(([on, set, title, disabled]) => (
            <button
              key={title}
              disabled={disabled}
              aria-pressed={on}
              className={on ? "on" : ""}
              onClick={() => set(!on)}
            >
              {title}
            </button>
          ))}
          {nearby.length > 0 && (
            <button
              aria-pressed={groupNearby}
              className={groupNearby ? "on" : ""}
              onClick={() => setGroupNearby(!groupNearby)}
            >
              近い候補をまとめる
            </button>
          )}
          {season && scav.length > 0 && exits && (
            <button
              className={showScav ? "on" : ""}
              aria-pressed={showScav}
              onClick={() => setScavMap(showScav ? "" : area.id)}
            >
              {showScav ? "PMCの出口に戻す" : "Scavの出口を見る"}
            </button>
          )}
          {area.wiki && (
            <button onClick={() => external(area.wiki)}>
              Wiki <ExternalLink size={13} />
            </button>
          )}
        </div>
      )}
      {!compact &&
        exits &&
        season &&
        (showScav || restrictedExits(area.slug)) && (
          <p className="hint">
            {showScav ? (
              <>
                <b className="gold">Scavの出口を表示中</b>　Friend’s Extract
                適用時にPMCが使える追加の1か所は、レイド内で確認してください。
              </>
            ) : (
              "今季の条件はピンか下の脱出地点一覧で確認できます。時間・スキルなどは報告を含みます。レイド内の表示を優先してください。"
            )}
          </p>
        )}
      <div className="atlas" ref={atlas}>
        {!compact && tasksOpen && (
          <section
            className="map-drawer"
            id="active-quests"
            aria-label="進行中のタスク"
          >
            <div className="drawer-heading between">
              <div>
                <h2>
                  <ListChecks size={16} />
                  進行中　{plan.candidates.length}件
                </h2>
                <small>
                  {area.name} · 鍵OK {plan.ready.length}件 · 選択{" "}
                  {entries.length}件
                </small>
              </div>
              <button
                ref={closeTasks}
                aria-label="タスク一覧を閉じる"
                onClick={dismissTasks}
              >
                <X size={17} />
              </button>
            </div>
            <div className="drawer-body" key={area.id}>
              <p className="hint">
                {plan.candidates.length
                  ? "チェックしたタスクを上に表示します。番号を押すと地点を拡大します。"
                  : "このマップに対象の目標はありません。"}
              </p>
              {drawerTasks.map(({ task, goals, access }) => {
                const index = pinIndices.get(task.id) ?? -1;
                const filtered = p.rank === "所持鍵のみ" && access !== "ready";
                return (
                  <div className="drawer-task" key={task.id}>
                    <label className="row">
                      <input
                        type="checkbox"
                        aria-label={task.name + " を出撃対象にする"}
                        disabled={filtered}
                        checked={index >= 0}
                        onChange={() => choose(task.id)}
                      />
                      <b className="grow">{task.name}</b>
                      <AccessBadge access={access} />
                    </label>
                    {filtered && <small>「所持鍵のみ」で対象外</small>}
                    {goals.map((o) => (
                      <div className="drawer-goal" key={o.id}>
                        {o.optional && "任意 · "}
                        {o.text}
                        {o.count > 1 && " · 残り " + remaining(p, task, o)}
                        <GoalKeys goal={o} map={area.id} />
                        <div className="drawer-pins">
                          {data.map(
                            (pin, i) =>
                              pin.index === index &&
                              pin.goalId === o.id && (
                                <button
                                  key={i}
                                  aria-label={task.name + " · 地点" + (i + 1)}
                                  style={{
                                    background: colors[index % colors.length],
                                  }}
                                  onClick={(e) => {
                                    const drawer =
                                      e.currentTarget.closest(".map-drawer")!;
                                    if (
                                      getComputedStyle(drawer).position ===
                                      "absolute"
                                    )
                                      dismissTasks();
                                    focusPoint(pin, i + 1);
                                  }}
                                >
                                  {i + 1}
                                  {pin.level &&
                                    " · " +
                                      (levels.find((f) => f.id === pin.level)
                                        ?.label || "")}
                                </button>
                              ),
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
              {!!otherTasks.length && (
                <details>
                  <summary>その他の進行中　{otherTasks.length}件</summary>
                  {otherTasks.map((t) => (
                    <div className="drawer-task" key={t.id}>
                      {t.name}
                    </div>
                  ))}
                </details>
              )}
            </div>
          </section>
        )}
        <div
          className="surface"
          data-names={(names && exits) || undefined}
          data-floor={floor || undefined}
        >
          <div ref={ref} className="mapcanvas" />
          {!compact && (
            <button
              className="task-toggle"
              ref={openTasks}
              aria-controls={tasksOpen ? "active-quests" : undefined}
              aria-expanded={tasksOpen}
              onClick={() => {
                setCompare(false);
                setTasksOpen(!tasksOpen);
              }}
            >
              <ListChecks size={16} /> 進行中 {plan.candidates.length}件
            </button>
          )}
          <button
            aria-label="全体表示"
            className="fit"
            onClick={() => {
              reset.current();
            }}
          >
            <LocateFixed size={16} />
          </button>
          {!compact && document.fullscreenEnabled && (
            <button
              className="map-expand"
              aria-label={full ? "全画面を終了" : "地図を全画面表示"}
              title={full ? "全画面を終了（Esc）" : "地図を全画面表示"}
              onClick={() => {
                const change = full
                  ? document.exitFullscreen()
                  : atlas.current?.requestFullscreen();
                void change?.catch(() =>
                  setMsg("全画面表示を切り替えられませんでした"),
                );
              }}
            >
              {full ? <Minimize size={16} /> : <Maximize size={16} />}
            </button>
          )}
          {showFloors && (
            <button
              className="compare-toggle"
              aria-pressed={compare}
              onClick={() => {
                setTasksOpen(false);
                setCompare(!compare);
              }}
            >
              <Layers size={15} />
              階別図
            </button>
          )}
          {showFloors && (
            <div className="floor-rail" role="group" aria-label="表示階">
              <button aria-pressed={!floor} onClick={() => setFloor("")}>
                全階
              </button>
              {levels.map((f) => {
                const count = data.filter((d) => d.level === f.id).length;
                return (
                  <button
                    key={f.id}
                    aria-label={f.label}
                    title={f.label + " · 目標 " + count + "件"}
                    aria-pressed={floor === f.id}
                    onClick={() => setFloor(f.id)}
                  >
                    {f.label}
                    {count > 0 && <i aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
          {(msg || (chosen?.layer && !background)) && (
            <span role="status" className="mapmsg">
              {msg || chosen?.label + "の主地図は地上図です"}
            </span>
          )}
          <small className="credit">
            ©{" "}
            {g?.svgPath
              ? (g.author ? g.author + " · " : "") + "CC BY-NC-SA 4.0 · "
              : ""}
            tarkov.dev
          </small>
        </div>
        {comparing && frame && g?.svgPath && (
          <FloorMaps
            key={area.id}
            geometry={g}
            path={g.svgPath}
            levels={levels}
            selected={floor}
            choose={setFloor}
            bounds={bounds}
            frame={frame}
            marks={[
              ...(doors
                ? area.locks
                    .filter(
                      ({ position: p }) =>
                        Number.isFinite(p.x) && Number.isFinite(p.z),
                    )
                    .map(({ position: p }) => ({
                      point: L.latLng(xy(p)),
                      level: locateFloor(levels, p)?.id,
                      color: "#fff",
                    }))
                : []),
              ...data.map((p, i) => ({
                point: L.latLng(xy(p)),
                level: p.level,
                color: colors[p.index % colors.length],
                number: i + 1,
              })),
            ]}
          />
        )}
      </div>
      {!compact && (
        <>
          {exits && !area.exits.length && (
            <p className="hint">
              このマップの脱出地点はデータ未配信です。ゲーム内で確認してください。
            </p>
          )}
          {exits && candidates.length > 0 && (
            <details className="exit-list" key={area.id}>
              <summary>
                {showScav && "Scav "}脱出地点一覧（全階） · {candidates.length}
                件
              </summary>
              <p className="hint">
                名前を押すと位置を確認できます。金枠は今回の追加候補です。
                {season && "条件にはプレイヤー報告を含みます。"}
                利用可否はレイド内の表示を優先してください。
              </p>
              <div>
                {candidates.map((e, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      focusPoint(e.position);
                      exitPins.current.get(e)?.openPopup();
                    }}
                  >
                    <ArrowUpRight size={17} />
                    <span>
                      {e.name}
                      {e.recent && <b className="gold">　追加</b>}
                      {e.info && <small>{e.info}</small>}
                    </span>
                  </button>
                ))}
              </div>
            </details>
          )}
          <p className="hint">
            {showFloors && (
              <>
                「階別図」で中央の枠内を比較できます。緑の点は目標のある階です。階不明のピンは主地図の全階に残ります。
                <br />
              </>
            )}
            {groupNearby &&
              nearby.length > 0 &&
              "「×4」は同じ目標の候補4か所、「2件」は同じタスクの別々の回収目標2件です。押すと各地点を拡大します。"}
            ピンの吹き出しでタスク名を押すと詳細を開けます。番号は巡回の参考順で、実線の先の点が本来の位置です。
          </p>
          <div className="map-quests">
            {entries.map(({ task, goals }, index) => {
              const color = colors[index % colors.length];
              const pins = data.flatMap((a, i) =>
                a.index === index ? [{ ...a, number: i + 1 }] : [],
              );
              return (
                <section className="map-quest" key={task.id}>
                  <h3>
                    <i style={{ background: color }} />
                    {task.name}
                  </h3>
                  {goals.map((goal) => {
                    const spots = pins.filter((a) => a.goalId === goal.id);
                    return (
                      <div className="map-objective" key={goal.id}>
                        <span>{goal.text}</span>
                        {spots.length ? (
                          <div className="map-spots">
                            {spots.map((a) => {
                              const floorName = showFloors
                                ? levels.find((f) => f.id === a.level)?.label ||
                                  "階不明"
                                : "";
                              return (
                                <button
                                  className="goal-link"
                                  key={a.number}
                                  aria-label={[
                                    a.title,
                                    a.goal,
                                    "地点" + a.number,
                                    floorName,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                  onClick={() => focusPoint(a, a.number)}
                                >
                                  <b style={{ background: color }}>
                                    {a.number}
                                  </b>
                                  {floorName}
                                  <LocateFixed size={14} />
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <small>地点指定なし / 不明</small>
                        )}
                      </div>
                    );
                  })}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
