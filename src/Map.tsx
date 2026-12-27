import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { floorImage, FloorMaps } from "./FloorMaps";
import { clusters, floors, locateFloor, spread } from "./floors";
import { layoutExitLabels } from "./exitLabels";
import { external } from "./data";
import { exitDetails } from "./extracts";
import { restrictedExits, untarSeason } from "./season";
import { type Entry, type Area, type Catalog, type Point } from "./model";
import { ExternalLink, LocateFixed, Layers, ArrowUpRight } from "lucide-react";

type Exit = ReturnType<typeof exitDetails>[number];
type Pin = Point & {
  title: string;
  goal: string;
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
) {
  const box = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = title;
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
export function MapView({
  area,
  entries,
  c,
  compact = false,
}: {
  area: Area;
  entries: Entry[];
  c: Catalog;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    reset = useRef<() => void>(() => {});
  const [floor, setFloor] = useState(""),
    [doors, setDoors] = useState(false),
    [exits, setExits] = useState(!compact),
    [scavMap, setScavMap] = useState(""),
    [names, setNames] = useState(true),
    [route, setRoute] = useState(true),
    [msg, setMsg] = useState("");
  const [compare, setCompare] = useState(false);
  const [frame, setFrame] = useState<L.LatLngBounds>();
  const g = area.geometry;
  const levels = useMemo(() => floors(g), [g]);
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
                a.title === task.name &&
                a.goal === o.text &&
                a.level === level &&
                (a.y === p.y ||
                  Math.abs((a.y ?? Infinity) - (p.y ?? Infinity)) < 0.5) &&
                Math.hypot(p.x - a.x, p.z - a.z) < 0.5,
            )
          )
            points.push({ ...p, title: task.name, goal: o.text, index, level });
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
      zoomSnap: 0.25,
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
    const fit = () => fitView(map);
    reset.current = fit;
    fit();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      popup?.update();
    });
    ro.observe(ref.current);
    return () => {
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
    const groups = L.layerGroup().addTo(map);
    const markers: {
      marker: L.Marker;
      location: L.LatLng;
      level?: string;
      number?: number;
      color: string;
    }[] = [];
    let selected = floor;
    function panPadding(): L.Point {
      if (!showFloors) return L.point(10, 24);
      return map.getSize().x <= 610 ? L.point(10, 88) : L.point(72, 24);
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
      const content = () =>
        pinText(title, detail, number ? p.y : undefined, note);
      const body = document.createElement("b");
      body.style.width = body.style.height = size + "px";
      body.style.backgroundColor = color;
      body.textContent = value;
      if (exit) {
        const label = document.createElement("span");
        label.className = "exit-name" + (exit.recent ? " recent" : "");
        label.textContent = title;
        body.append(label);
      }
      if (number && level && !compact) {
        const badge = document.createElement("span");
        badge.className = "pin-floor";
        badge.textContent = level.label;
        body.append(badge);
      }
      const icon = L.divIcon({
        className: exit ? "pin exit-pin" : "pin",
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
        .bindPopup(content(), {
          className: "pin-info",
          minWidth: 165,
          maxWidth: 410,
          maxHeight: compact ? 148 : 265,
          autoPanPaddingTopLeft: [10, showFloors ? 52 : 12],
          autoPanPaddingBottomRight: panPadding(),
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

    const placeNames = () => {
      if (exits) layoutExitLabels(map.getContainer());
    };
    // Keep the selected marker and its open popup alive across floor changes.
    const draw = (id: string, focus?: number) => {
      selected = id;
      lines.clearLayers();
      groups.clearLayers();
      const goals = markers.filter(({ marker, level, number }) => {
        const visible = !id || !level || level === id;
        if (!visible && pins.hasLayer(marker)) pins.removeLayer(marker);
        if (visible && !number && !pins.hasLayer(marker)) pins.addLayer(marker);
        return visible && number !== undefined;
      });
      const anchors = goals.map((m) => map.latLngToLayerPoint(m.location));
      const overview = map.getZoom() < 2;
      const bins = clusters(anchors, overview ? 38 : 0);
      const occupied = Array.from(exitPins.current.values())
        .filter((marker) => pins.hasLayer(marker))
        .map((marker) => map.latLngToLayerPoint(marker.getLatLng()));
      const positions = spread(
        bins,
        overview ? 36 : compact || id ? 29 : 37,
        occupied,
      );
      if (route && bins.length > 1)
        L.polyline(
          bins.map((b) => map.layerPointToLatLng([b.x, b.y])),
          { color: "#ffe9be", weight: 2, dashArray: "5 6", interactive: false },
        ).addTo(lines);
      bins.forEach((bin, i) => {
        const point = positions[i];
        const members = bin.indices.map((j) => goals[j]);
        if (members.length > 1) {
          for (const m of members) pins.removeLayer(m.marker);
          const center = map.layerPointToLatLng([bin.x, bin.y]);
          const label = document.createElement("b");
          label.textContent = members.length + "件";
          const colors = [...new Set(members.map((m) => m.color))];
          label.style.background = colors.length === 1 ? colors[0] : "#f5efe3";
          const icon = L.divIcon({
            className: "goal-group",
            html: label,
            iconSize: [38, 34],
          });
          const group = L.marker(map.layerPointToLatLng([point.x, point.y]), {
            icon,
            zIndexOffset: 3200,
          }).addTo(groups);
          group
            .getElement()
            ?.setAttribute("aria-label", "目標" + members.length + "件を拡大");
          group.on("click", () => {
            map.closePopup();
            const radius = Math.max(
              ...members.map((m) => map.distance(m.location, center)),
            );
            // Leave room for the comparison panel and the bottom controls.
            const size = map.getSize();
            const available = Math.min(size.x * 0.7, size.y * 0.55);
            const zoom =
              Math.floor(4 * Math.log2(available / (2 * radius))) / 4;
            map.setView(
              center,
              Math.max(
                map.getZoom() + 0.5,
                Math.min(zoom, radius > 16 ? 2.25 : 3),
              ),
              { animate: false },
            );
            if (
              showFloors &&
              new Set(members.map((m) => m.level).filter(Boolean)).size > 1
            )
              setCompare(true);
          });
          return;
        }
        const { marker, location, color, number } = members[0];
        if (!pins.hasLayer(marker)) pins.addLayer(marker);
        const moved = point !== bin;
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
    const reposition = () => draw(selected);
    const resized = () => {
      const padding = panPadding();
      for (const { marker } of markers)
        marker.getPopup()!.options.autoPanPaddingBottomRight = padding;
    };
    map.on("moveend resize", placeNames);
    map.on("resize", resized);
    map.on("zoomend", reposition);
    return () => {
      map.off("moveend resize", placeNames);
      exitPins.current.clear();
      map.off("resize", resized);
      map.off("zoomend", reposition);
      groups.remove();
      lines.remove();
      pins.remove();
      filterPins.current = () => {};
    };
  }, [
    area,
    pointsKey,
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
  return (
    <div className={"mapwrap " + (compact ? "small" : "")}>
      {!compact && (
        <div className="row wrap">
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
      <div className="atlas">
        <div
          className="surface"
          data-names={(names && exits) || undefined}
          data-floor={floor || undefined}
        >
          <div ref={ref} className="mapcanvas" />
          <button
            aria-label="全体表示"
            className="fit"
            onClick={() => {
              reset.current();
            }}
          >
            <LocateFixed size={16} />
          </button>
          {showFloors && (
            <button
              className="compare-toggle"
              aria-pressed={compare}
              onClick={() => setCompare(!compare)}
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
            「○件」を押すと目標を拡大します。番号は巡回の参考順、実線の先の点が本来の位置です。
          </p>
          {data.map((a, i) => (
            <button
              className="goal-link"
              key={i}
              onClick={() => focusPoint(a, i + 1)}
            >
              <b style={{ background: colors[a.index % colors.length] }}>
                {i + 1}
              </b>
              {showFloors && (
                <span className="floor-tag">
                  {levels.find((f) => f.id === a.level)?.label || "階不明"}
                </span>
              )}
              <span>
                {a.title} · {a.goal}
              </span>
              <LocateFixed size={16} />
            </button>
          ))}
          {entries.flatMap((e) =>
            e.goals
              .filter((o) => !o.points.some((p) => p.map === area.id))
              .map((o) => (
                <div className="line muted" key={e.task.id + o.id}>
                  地点指定なし / 不明　{e.task.name} · {o.text}
                </div>
              )),
          )}
        </>
      )}
    </div>
  );
}
