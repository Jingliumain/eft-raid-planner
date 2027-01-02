import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  bunkerSize,
  bunkerImage,
  bunkerSource,
  bunkerFloors,
  bunkerExit,
  bunkerLocks,
  usesBunkerPlan,
} from "./bunker";
import { tileGrid, validTilePath } from "./tiles";
import { floorImage, FloorMaps } from "./FloorMaps";
import {
  floors,
  locateFloor,
  nearbyCandidates,
  spread,
  type MarkerVisibility,
} from "./floors";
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
  SlidersHorizontal,
  MonitorPlay,
  Flag,
  X,
} from "lucide-react";

import { colors, routePins } from "./route";
import { BriefGoals, BriefingHeader } from "./Briefing";

type Exit = ReturnType<typeof exitDetails>[number];

function exitFaction(e: Exit) {
  switch (e.faction) {
    case "pmc":
      return "PMC";
    case "shared":
      return "PMC・SCAV共通";
    case "scav":
      return "SCAV";
    default:
      return "対象不明";
  }
}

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

// Leaflet takes CSS pixels, whereas the surrounding labels follow the
// root font size. Increase both the icon and its collision area on large
// displays. Keep the baseline tap targets at smaller sizes.
const pinScale = () =>
  Math.max(
    1,
    parseFloat(getComputedStyle(document.documentElement).fontSize) / 16,
  );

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
  const { plan, p, choose, openTask, report, target, briefing, go, mapMemory } =
    useStore();
  const memory =
    !compact && mapMemory.current?.id === area.id
      ? mapMemory.current
      : undefined;
  const [floor, setFloor] = useState(memory?.floor ?? ""),
    [doors, setDoors] = useState(memory?.doors ?? false),
    [pmc, setPmc] = useState(memory?.pmc ?? !compact),
    [scav, setScav] = useState(memory?.scav ?? !compact),
    [names, setNames] = useState(memory?.names ?? true),
    [groupNearby, setGroupNearby] = useState(memory?.groupNearby ?? true),
    [route, setRoute] = useState(memory?.route ?? true),
    [msg, setMsg] = useState("");
  const atlas = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  // Offline/update alerts and seasonal notices can take several lines.
  // Size the map from its real document position, even after an alert wraps.
  useLayoutEffect(() => {
    if (compact || briefing || full) return;
    const surface = atlas.current!;
    const wrap = surface.parentElement!;
    const content = surface.closest(".map-page")!;
    const measure = () => {
      const top =
        Math.ceil(surface.getBoundingClientRect().top + window.scrollY) + "px";
      if (wrap.style.getPropertyValue("--map-start") !== top)
        wrap.style.setProperty("--map-start", top);
    };
    measure();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(content);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      wrap.style.removeProperty("--map-start");
    };
  }, [compact, briefing, full, area.id]);
  const [compare, setCompare] = useState(false);
  const [layers, setLayers] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!layers) return;
    const outside = (event: PointerEvent) => {
      if (!tools.current?.contains(event.target as Node)) setLayers(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
        event.stopPropagation();
        setLayers(false);
        toggle.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [layers]);
  const [tasksOpen, setTasksOpen] = useState(
    () =>
      !compact &&
      (memory?.tasksOpen !== undefined
        ? memory.tasksOpen && matchMedia("(min-width: 850px)").matches
        : plan.candidates.length > 0 &&
          matchMedia("(min-width: 1140px)").matches),
  );
  useEffect(() => {
    if (!compact)
      mapMemory.current = {
        id: area.id,
        floor,
        doors,
        pmc,
        scav,
        names,
        groupNearby,
        route,
        tasksOpen,
        view:
          mapMemory.current?.id === area.id
            ? mapMemory.current.view
            : undefined,
      };
  }, [
    compact,
    area.id,
    floor,
    doors,
    pmc,
    scav,
    names,
    groupNearby,
    route,
    tasksOpen,
    mapMemory,
  ]);
  useEffect(() => {
    if (compact) return;
    const small = matchMedia("(max-width: 849px)");
    const resize = () => {
      if (small.matches) setTasksOpen(false);
    };
    small.addEventListener("change", resize);
    return () => small.removeEventListener("change", resize);
  }, [compact]);
  const openTasks = useRef<HTMLButtonElement>(null);
  const closeTasks = useRef<HTMLButtonElement>(null);
  function dismissTasks() {
    setTasksOpen(false);
    requestAnimationFrame(() =>
      openTasks.current?.focus({ preventScroll: true }),
    );
  }
  useEffect(() => {
    if (!tasksOpen || briefing) return;
    closeTasks.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]"))
        dismissTasks();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [tasksOpen, briefing]);
  const [frame, setFrame] = useState<L.LatLngBounds>();
  const [scale, updateScale] = useState(pinScale);
  useEffect(() => {
    const resize = () => updateScale(pinScale());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const g = area.geometry;
  const bunker = usesBunkerPlan(area);
  const grid = useMemo(() => (g?.svgPath ? undefined : tileGrid(g)), [g]);
  const levels = useMemo(() => floors(g, area.slug), [g, area.slug]);
  const chosen = levels.find((f) => f.id === floor);
  const background = chosen?.svg;
  const tileFloor = grid && chosen?.layer?.tilePath;
  const showFloors = !compact && levels.length > 0;
  const data = useMemo(
    () => routePins(entries, area, levels),
    [entries, area, levels],
  );
  const pointsKey = JSON.stringify(data);
  const nearby = useMemo(() => nearbyCandidates(data), [data]);
  const previousArea = useRef(area.id);
  useEffect(() => {
    if (previousArea.current === area.id) return;
    previousArea.current = area.id;
    setFloor("");
    setCompare(false);
  }, [area.id]);
  const mapRef = useRef<L.Map | null>(null);
  const { xy, bounds } = useMemo(() => {
    const theta = ((bunker ? 0 : g?.coordinateRotation || 0) * Math.PI) / 180;
    const xy = ({ x, z }: Point): L.LatLngTuple => [
      x * Math.sin(theta) + z * Math.cos(theta),
      x * Math.cos(theta) - z * Math.sin(theta),
    ];
    if (bunker)
      return {
        xy,
        bounds: L.latLngBounds([-bunkerSize.height, 0], [0, bunkerSize.width]),
      };
    const bounds = L.latLngBounds(
      (
        g?.bounds || [
          [800, -800],
          [-800, 800],
        ]
      ).map(([x, z]) => xy({ x, z })),
    );
    return { xy, bounds };
  }, [g, bunker]);
  const exitPins = useRef(new Map<Exit, L.Marker>());
  const season = c.season === untarSeason;
  const allExits = useMemo(() => {
    const list: Exit[] = [];
    for (const e of exitDetails(area, c)) {
      if (bunker) {
        const mark = bunkerExit(e.name);
        if (mark)
          list.push({
            ...e,
            position: mark.position,
            info: [mark.info, e.info].filter(Boolean).join(" · "),
          });
        continue;
      }
      const p = e.position;
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.z) ||
        (g?.svgPath && !bounds.pad(0.03).contains(xy(p)))
      )
        continue;
      if (
        list.some(
          (other) =>
            other.faction === e.faction &&
            other.name === e.name &&
            Math.hypot(other.position.x - p.x, other.position.z - p.z) < 3 &&
            locateFloor(levels, other.position) === locateFloor(levels, p),
        )
      )
        continue;
      list.push(e);
    }
    // Place PMC exits first. Give overlapping SCAV exits their own space.
    return list.sort(
      (a, b) =>
        Number(a.faction === "scav") - Number(b.faction === "scav") ||
        a.name.localeCompare(b.name, "en"),
    );
  }, [area, c, g, bounds, xy, levels, bunker]);
  const hasScav = allExits.some(
    (e) => e.faction === "scav" || e.faction === "shared",
  );
  const exits = pmc || (scav && hasScav);
  const candidates = useMemo(
    () =>
      allExits.filter((e) =>
        e.faction === "scav"
          ? scav
          : e.faction === "shared"
            ? pmc || scav
            : pmc,
      ),
    [allExits, pmc, scav],
  );
  function fitView(map: L.Map, region = bounds) {
    const narrow = map.getSize().x <= 610;
    map.fitBounds(
      region,
      compact
        ? {
            paddingTopLeft: [16, 16],
            paddingBottomRight: [16, narrow ? 54 : 26],
            animate: false,
          }
        : {
            paddingTopLeft: [narrow ? 26 : 18, 50],
            paddingBottomRight: [
              bunker && !narrow
                ? 110
                : showFloors && !narrow
                  ? 64
                  : narrow
                    ? 26
                    : 18,
              (showFloors || bunker) && narrow ? 92 : 38,
            ],
            animate: false,
          },
    );
  }
  useEffect(() => {
    if (!ref.current) return;
    const crs = grid
      ? {
          ...L.CRS.Simple,
          transformation: new L.Transformation(
            grid.sx,
            grid.tx,
            -grid.sy,
            grid.ty,
          ),
        }
      : L.CRS.Simple;
    const map = L.map(ref.current, {
      crs,
      minZoom: -5,
      maxZoom: 6,
      zoomSnap: 0.05,
      trackResize: false,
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
    let overviewZoom: number, overviewCenter: L.LatLng;
    const overview = () =>
      map.getZoom() === overviewZoom &&
      map.project(map.getCenter()).distanceTo(map.project(overviewCenter)) < 2;
    const fit = () => {
      fitView(map);
      overviewZoom = map.getZoom();
      overviewCenter = map.getCenter();
    };
    const fullscreenChanged = () =>
      setFull(document.fullscreenElement === atlas.current);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    reset.current = fit;
    fit();
    const saved = memory?.view;
    if (saved && !target)
      map.setView(saved.center, saved.zoom, { animate: false });
    const ro = new ResizeObserver(() => {
      const refit =
        overview() &&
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
      if (!compact && mapMemory.current?.id === area.id) {
        const { lat, lng } = map.getCenter();
        mapMemory.current.view = overview()
          ? undefined
          : {
              center: [lat, lng],
              zoom: map.getZoom(),
            };
      }
      map.remove();
      mapRef.current = null;
    };
    // Keep the viewport through floor/selection changes. The tile grid
    // can arrive later if the player refreshes an older catalog.
  }, [area.id, compact, grid]);
  useEffect(() => {
    const map = mapRef.current!;
    if (grid) {
      // Each Lab floor is a separate plan. Stacking the images would
      // show rooms on another floor through the transparent parts.
      const tiles = L.tileLayer(
        validTilePath(tileFloor) ? tileFloor : grid.tilePath,
        {
          tileSize: grid.size,
          minZoom: -5,
          minNativeZoom: 2,
          maxNativeZoom: 6,
          noWrap: true,
          bounds,
          keepBuffer: 1,
        },
      );
      let failed = false;
      setMsg("地図を取得中…");
      tiles.on("loading", () => {
        failed = false;
      });
      tiles.on("tileerror", () => {
        failed = true;
      });
      tiles.on("load", () =>
        setMsg(
          failed
            ? "地図の一部を取得できません · 通信状態を確認してください"
            : "",
        ),
      );
      tiles.addTo(map);
      const retry = () => tiles.redraw();
      window.addEventListener("online", retry);
      return () => {
        window.removeEventListener("online", retry);
        tiles.off("loading tileerror load");
        tiles.remove();
      };
    }
    const images = L.layerGroup().addTo(map);
    let alive = true,
      blob = "";
    setMsg(
      g?.svgPath || bunker ? "地図を取得中…" : "背景未対応 · 位置の概略のみ",
    );
    if (g?.svgPath || bunker)
      void (async () => {
        try {
          const url = bunker
            ? import.meta.env.BASE_URL + bunkerImage
            : await floorImage(g!.svgPath!, levels, background);
          if (!alive) {
            if (!bunker) URL.revokeObjectURL(url);
            return;
          }
          if (!bunker) blob = url;
          L.imageOverlay(url, bounds)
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
  }, [
    area.id,
    compact,
    g,
    bounds,
    levels,
    background,
    grid,
    tileFloor,
    bunker,
  ]);
  const comparing = showFloors && compare && !briefing;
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
      exit?: Exit;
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
          compact ? 12 : width <= 390 ? 96 : 80,
        ),
        autoPanPaddingBottomRight:
          !showFloors && !bunker
            ? L.point(10, 24)
            : width <= 610
              ? L.point(10, 88)
              : L.point(bunker ? 112 : 72, 24),
      };
    }
    const diameter = (size: number) => Math.round((size * scale) / 2) * 2;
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
      const note =
        p.landmark ??
        (levels.length ? (level ? level.label + "（推定）" : "階不明") : "");
      const goal = number ? data[number - 1] : undefined;
      const content = (interactive = false) =>
        pinText(
          title,
          detail,
          goal && !p.landmark ? p.y : undefined,
          [note, number && pickupNotes.get(number)].filter(Boolean).join(" · "),
          interactive && goal
            ? {
                open: () => openTask(goal.taskId),
                wiki: entries[goal.index].task.wiki,
              }
            : undefined,
        );
      size = diameter(size);
      const body = markerBody(
        value,
        size,
        color,
        number && !compact ? level?.label : undefined,
      );
      if (exit) {
        const label = document.createElement("span");
        label.className = "exit-name" + (exit.recent ? " recent" : "");
        label.textContent = grid && level ? level.label + " · " + title : title;
        body.append(label);
      }
      const icon = L.divIcon({
        className: exit
          ? "pin exit-pin exit-" + (exit.faction || "unknown")
          : number
            ? "pin goal-pin"
            : "pin",
        html: body,
        iconSize: [size, size],
      });
      const location = L.latLng(xy(p));
      const marker = L.marker(location, {
        icon,
        zIndexOffset: exit ? 2000 : number ? 2600 : 1600,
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
            [
              value + (number && !compact ? level?.label || "" : ""),
              title,
              detail,
              note,
            ]
              .filter(Boolean)
              .join(" · "),
          );
      });
      marker.on("popupopen", () => {
        marker.closeTooltip();
        if (!compact && !selected && level) setFloor(level.id);
        if (!compact && bunker && exit)
          setFloor(bunkerExit(exit.name)?.floor ?? "");
      });
      marker.on("tooltipopen", () => {
        if (marker.isPopupOpen()) marker.closeTooltip();
      });
      if (exit) exitPins.current.set(exit, marker);
      markers.push({ marker, location, level: level?.id, number, color, exit });
    }
    if (exits)
      for (const e of candidates) {
        const faction = exitFaction(e);
        dot(
          e.position,
          e.faction === "scav" ? "#63b5ff" : e.faction ? "#5cf1be" : "#bdcbd1",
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
      for (const e of bunker ? bunkerLocks(area) : area.locks)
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
        diameter(28),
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
          iconSize: [diameter(28), diameter(28)],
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
            [body.textContent, pin.title, summary, level, label]
              .filter(Boolean)
              .join(" · "),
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
      const goals: typeof markers = [],
        visibleExits: typeof markers = [];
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
        if (m.exit) visibleExits.push(m);
        else if (!number) {
          if (!pins.hasLayer(marker)) pins.addLayer(marker);
        } else if (!group) goals.push(m);
        else if (group.number === number) goals.push(group);
      }
      // Only constrain a fitted overview. A zoomed map can have hundreds of
      // points outside its viewport and must keep them at their real locations.
      const view = map.getContainer().getBoundingClientRect();
      const controls = Array.from(
        map
          .getContainer()
          .parentElement!.querySelectorAll(
            ".task-toggle,.map-expand,.leaflet-control-zoom,.fit,.compare-toggle,.floor-rail,.credit",
          ),
        (el) => el.getBoundingClientRect(),
      ).filter((r) => r.width && r.height);
      const offset = map.containerPointToLayerPoint([0, 0]);
      const badge = showFloors && !id ? Math.ceil(16 * scale) : 0;
      const fitted = map.getBounds().contains(bounds);
      const visible: MarkerVisibility | undefined = fitted
        ? (point, box) => {
            const x = point.x - offset.x + view.left,
              y = point.y - offset.y + view.top;
            const left = x - box.left,
              right = x + box.right,
              top = y - box.top,
              bottom = y + box.bottom;
            return (
              left >= view.left &&
              right <= view.right &&
              top >= view.top &&
              bottom <= view.bottom &&
              controls.every(
                (r) =>
                  right < r.left ||
                  left > r.right ||
                  bottom < r.top ||
                  top > r.bottom,
              )
            );
          }
        : undefined;
      const anchor = (m: (typeof markers)[number]) =>
        map.latLngToLayerPoint(m.location);
      const exitAnchors = visibleExits.map(anchor);
      const exitRadius = view.width <= 500 ? 12 : Math.ceil(16 * scale);
      const occupied = spread(exitAnchors, exitRadius * 2, [], 0, {
        exitRadius,
        markers: [],
        visible,
      });
      const anchors = goals.map(anchor);
      const positions = spread(anchors, diameter(30), occupied, badge, {
        exitRadius,
        markers: goals.map((m) => {
          const group = !!m.number && collapsed.has(m.number);
          return { group, floor: !!m.level };
        }),
        visible,
      });
      if (route && goals.length > 1)
        L.polyline(
          goals.map((m) => m.location),
          { color: "#ffe9be", weight: 2, dashArray: "5 6", interactive: false },
        ).addTo(lines);
      function place(
        { marker, location, color, number }: (typeof markers)[number],
        point: { x: number; y: number },
        moved: boolean,
      ) {
        if (!pins.hasLayer(marker)) pins.addLayer(marker);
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
        if (number && focus === number) marker.openPopup();
      }
      visibleExits.forEach((m, i) =>
        place(m, occupied[i], occupied[i] !== exitAnchors[i]),
      );
      goals.forEach((m, i) =>
        place(m, positions[i], positions[i] !== anchors[i]),
      );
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
    let frame = 0;
    const resized = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => draw(selected));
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
      cancelAnimationFrame(frame);
      map.off("resize", resized);
      map.off("zoomend", reposition);
      lines.remove();
      pins.remove();
      filterPins.current = () => {};
    };
  }, [
    area,
    bunker,
    grid,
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
    scale,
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
    if (!briefing && !document.fullscreenElement) {
      const box = map.getContainer().getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight)
        map.getContainer().scrollIntoView({ block: "center" });
    }
    // Transit / exit reference pins need enough context to see the approach.
    map.setView(xy(p), Math.max(p.landmark ? 1 : 3, map.getZoom()), {
      animate: false,
    });
    setFloor(id);
    filterPins.current(id, number);
  }
  // A shortcut is a one-off request. Pan once and leave subsequent manual
  // zoom, floor and task changes under the player’s control.
  useEffect(() => {
    if (compact || !target) return;
    const n = data.findIndex(
      (pin, i) =>
        pin.taskId === target.taskId &&
        (!target.goalId || pin.goalId === target.goalId) &&
        (!target.number || target.number === i + 1),
    );
    if (n < 0) return;
    setCompare(false);
    if (atlas.current && atlas.current.clientWidth <= 790) setTasksOpen(false);
    const frame = requestAnimationFrame(() => focusPoint(data[n], n + 1));
    return () => cancelAnimationFrame(frame);
  }, [target, compact]);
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
      {!compact && !briefing && (
        <div
          ref={tools}
          className={"row wrap map-tools" + (layers ? " show-layers" : "")}
        >
          {controls}
          <button
            className="layer-toggle"
            ref={toggle}
            aria-controls="map-layers"
            aria-expanded={layers}
            aria-label="表示設定"
            title="表示設定"
            onClick={() => setLayers(!layers)}
          >
            <SlidersHorizontal size={17} />
            <span>表示設定</span>
          </button>
          <div
            className="layers row wrap"
            id="map-layers"
            role="group"
            aria-label="地図の表示項目"
          >
            {(
              [
                [
                  pmc,
                  setPmc,
                  hasScav ? "PMC脱出" : "脱出候補",
                  false,
                  "pmc-toggle",
                ],
                ...(hasScav
                  ? [[scav, setScav, "SCAV脱出", false, "scav-toggle"] as const]
                  : []),
                [names && exits, setNames, "脱出地点名", !exits],
                [doors, setDoors, "鍵の場所"],
                [route, setRoute, "巡回順", bunker],
              ] as const
            ).map(([on, set, title, disabled, style]) => (
              <button
                key={title}
                disabled={disabled}
                aria-pressed={on}
                className={on ? "on " + (style || "") : ""}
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
            {area.wiki && (
              <button onClick={() => external(area.wiki)}>
                Wiki <ExternalLink size={13} />
              </button>
            )}
          </div>
          <div className="map-actions row">
            <button
              className="view-raid"
              aria-label="レイド表示"
              onClick={() => {
                setLayers(false);
                go("マップ", "briefing");
              }}
            >
              <MonitorPlay size={17} />
              レイド表示
            </button>
            {!!entries.length && (
              <button
                aria-label="レイド結果を記録"
                title="レイド結果を記録"
                onClick={() => {
                  setLayers(false);
                  report();
                }}
              >
                <Flag size={16} />
                <span>結果を記録</span>
              </button>
            )}
          </div>
        </div>
      )}
      {!compact &&
        !briefing &&
        exits &&
        season &&
        ((scav && hasScav) || restrictedExits(area.slug)) && (
          <p className="hint season-exits">
            {scav &&
              hasScav &&
              "Friend’s Extract 適用時にPMCが使えるSCAV脱出はレイド内で確認してください。"}
            {pmc &&
              restrictedExits(area.slug) &&
              "ピンと一覧の今季の条件はプレイヤー報告を含みます。"}
          </p>
        )}
      <div className="atlas" ref={atlas}>
        {briefing && (
          <>
            <BriefingHeader />
            {!!entries.length && (
              <BriefGoals data={data} levels={levels} focus={focusPoint} />
            )}
          </>
        )}
        {!compact && !briefing && tasksOpen && (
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
                      <b
                        className="grow"
                        style={{
                          color:
                            index >= 0
                              ? colors[index % colors.length]
                              : undefined,
                        }}
                      >
                        {task.name}
                      </b>
                      <AccessBadge access={access} />
                    </label>
                    {filtered && <small>「所持鍵のみ」で対象外</small>}
                    {goals.map((o) => (
                      <div className="drawer-goal" key={o.id}>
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
                                  aria-label={
                                    task.name +
                                    " · 地点" +
                                    (i + 1) +
                                    (pin.level
                                      ? " · " +
                                        (levels.find((f) => f.id === pin.level)
                                          ?.label || "")
                                      : "")
                                  }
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
                      <button className="link" onClick={() => openTask(t.id)}>
                        {t.name}
                      </button>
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
          {!compact && !briefing && (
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
              if (bunker) setFloor("");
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
          {showFloors && !briefing && (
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
          {!compact && bunker && (
            <div
              className="floor-rail bunker-rail"
              role="group"
              aria-label="フロアを拡大"
            >
              <button
                aria-pressed={!floor}
                onClick={() => {
                  setFloor("");
                  reset.current();
                }}
              >
                全階
              </button>
              {bunkerFloors.map(
                ({ label, box: [left, top, right, bottom] }, n) => (
                  <button
                    key={n}
                    aria-label={n + "F " + label}
                    aria-pressed={floor === String(n)}
                    title={label}
                    onClick={() => {
                      const map = mapRef.current!;
                      map.closePopup();
                      setFloor(String(n));
                      fitView(
                        map,
                        L.latLngBounds([-bottom, left], [-top, right]),
                      );
                    }}
                  >
                    {n}F<span>{label}</span>
                  </button>
                ),
              )}
            </div>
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
          {(msg || (chosen?.layer && !background && !tileFloor)) && (
            <span role="status" className="mapmsg">
              {msg || chosen?.label + "の主地図は地上図です"}
            </span>
          )}
          {bunker ? (
            <small className="credit">
              <a href={bunkerSource} target="_blank" rel="noopener noreferrer">
                © RE3MR · v.02
              </a>
              {" · "}
              <a
                href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                target="_blank"
                rel="noopener noreferrer"
              >
                CC BY-NC-SA 4.0
              </a>
            </small>
          ) : (
            <small className="credit">
              ©{" "}
              {g?.svgPath
                ? (g.author ? g.author + " · " : "") + "CC BY-NC-SA 4.0 · "
                : ""}
              tarkov.dev
            </small>
          )}
        </div>
        {comparing && frame && g && (g.svgPath || grid) && (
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
      {!compact && !briefing && (
        <>
          {exits && !area.exits.length && (
            <p className="hint">
              このマップの脱出地点はデータ未配信です。ゲーム内で確認してください。
            </p>
          )}
          {exits && candidates.length > 0 && (
            <details className="exit-list" key={area.id}>
              <summary>脱出地点一覧（全階） · {candidates.length}件</summary>
              <p className="hint">
                名前を押すと位置を確認できます。金枠は今回の追加候補です。
                {season && "条件にはプレイヤー報告を含みます。"}
                利用可否はレイド内の表示を優先してください。
              </p>
              <div>
                {candidates.map((e, i) => (
                  <button
                    key={i}
                    className={"exit-" + (e.faction || "unknown")}
                    onClick={() => {
                      focusPoint(e.position);
                      exitPins.current.get(e)?.openPopup();
                    }}
                  >
                    <ArrowUpRight size={17} />
                    <span>
                      <small className="exit-faction">{exitFaction(e)}</small>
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
            {bunker && (
              <>
                階ボタンで対応する区画を拡大します。脱出・鍵のピンは図中の目印です。地図に印刷された記号は非表示にできません。
                <br />
              </>
            )}
            {showFloors && (
              <>
                「階別図」で中央の枠内を比較できます。緑の点は目標のある階です。階不明のピンは主地図の全階に残ります。
                <br />
              </>
            )}
            {groupNearby &&
              nearby.length > 0 &&
              "「×4」は同じ目標の候補4か所、「2件」は同じタスクの別々の回収目標2件です。押すと各地点を拡大します。"}
            ピンの吹き出しでタスク名を押すと詳細を開けます。番号は巡回の参考順です。番号や出口が重なるときは、実線の先の点が本来の位置です。
          </p>
          <div className="map-quests">
            {entries.map(({ task, goals }, index) => {
              const color = colors[index % colors.length];
              const pins = data.flatMap((a, i) =>
                a.index === index ? [{ ...a, number: i + 1 }] : [],
              );
              return (
                <section className="map-quest" key={task.id}>
                  <h2>
                    <i style={{ background: color }} />
                    <button className="link" onClick={() => openTask(task.id)}>
                      {task.name}
                    </button>
                  </h2>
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
                                    "地点" + a.number + floorName,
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
