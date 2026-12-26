import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { floors, locateFloor, spread } from "./floors";
import { download, get, put, external } from "./data";
import { type Entry, type Area, type Catalog, type Point } from "./model";
import { ExternalLink, LocateFixed } from "lucide-react";

const files = new Map<string, Promise<string>>();
function loadSvg(url: string) {
  if (
    !/^https:\/\/assets\.tarkov\.dev\/maps\/svg\/[a-zA-Z0-9._-]+\.svg$/.test(
      url,
    )
  )
    throw Error("地図URLが未対応です");
  if (!files.has(url))
    files.set(
      url,
      (async () => {
        const cached = await get(url);
        if (cached) return cached;
        const text = await download(url);
        if (!text.includes("<svg")) throw Error("地図データが不正です");
        await put(url, text);
        return text;
      })().catch((e) => {
        files.delete(url);
        throw e;
      }),
    );
  return files.get(url)!;
}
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
    [route, setRoute] = useState(true),
    [msg, setMsg] = useState("");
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
    const fit = () =>
      map.fitBounds(bounds, { padding: [12, 12], animate: false });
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
    reset.current = () =>
      map.fitBounds(bounds, { padding: [12, 12], animate: false });
    const images = L.layerGroup().addTo(map);
    let alive = true,
      blob = "";
    setMsg(g?.svgPath ? "地図を取得中…" : "背景未対応 · 位置の概略のみ");
    if (g?.svgPath)
      void (async () => {
        try {
          // Render as an inert image. Never attach downloaded markup to the app DOM.
          const text = await loadSvg(g.svgPath!);
          if (!alive) return;
          const xml = new DOMParser().parseFromString(text, "image/svg+xml");
          if (xml.documentElement.localName !== "svg") throw Error();
          for (const layer of levels) {
            if (!layer.svg) continue;
            const el = xml.getElementById(layer.svg);
            if (el) {
              el.style.display = layer.svg === background ? "inline" : "none";
              if (
                layer.svg === background &&
                el.parentElement === xml.documentElement
              )
                xml.documentElement.append(el);
            }
          }
          xml.documentElement.setAttribute("preserveAspectRatio", "none");
          blob = URL.createObjectURL(
            new Blob([new XMLSerializer().serializeToString(xml)], {
              type: "image/svg+xml",
            }),
          );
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
    ) {
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.z) ||
        (g?.svgPath && !bounds.pad(0.025).contains(xy(p)))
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
      body.style.background = color;
      body.textContent = value;
      if (number && level && !compact) {
        const badge = document.createElement("span");
        badge.className = "pin-floor";
        badge.textContent = level.label;
        body.append(badge);
      }
      const icon = L.divIcon({
        className: "pin",
        html: body,
        iconSize: [size, size],
      });
      const location = L.latLng(xy(p));
      const marker = L.marker(location, { icon, zIndexOffset: size * 100 })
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
          autoPanPaddingTopLeft: [10, 12],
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
      markers.push({ marker, location, level: level?.id, number, color });
    }
    if (exits)
      for (const e of area.exits)
        if (e.faction !== "scav")
          dot(
            e.position,
            "#71dfc2",
            e.name,
            "↗",
            19,
            "脱出候補 · " + e.faction,
          );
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

    // Keep the selected marker and its open popup alive across floor changes.
    const draw = (id: string, focus?: number) => {
      selected = id;
      lines.clearLayers();
      const goals = markers.filter(({ marker, level, number }) => {
        const visible = !id || !level || level === id;
        if (visible && !pins.hasLayer(marker)) pins.addLayer(marker);
        if (!visible && pins.hasLayer(marker)) pins.removeLayer(marker);
        return visible && number !== undefined;
      });
      const anchors = goals.map((m) => map.latLngToLayerPoint(m.location));
      const positions = spread(anchors, compact ? 28 : 42);
      if (route)
        L.polyline(
          goals.map((m) => m.location),
          { color: "#ffe9be", weight: 2, dashArray: "5 6", interactive: false },
        ).addTo(lines);
      goals.forEach(({ marker, location, color, number }, i) => {
        const point = positions[i];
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
    };
    filterPins.current = draw;
    draw(selected);
    const reposition = () => draw(selected);
    const resized = () => {
      const padding = panPadding();
      for (const { marker } of markers)
        marker.getPopup()!.options.autoPanPaddingBottomRight = padding;
    };
    map.on("resize", resized);
    map.on("zoomend", reposition);
    return () => {
      map.off("resize", resized);
      map.off("zoomend", reposition);
      lines.remove();
      pins.remove();
      filterPins.current = () => {};
    };
  }, [area, pointsKey, doors, exits, route, compact, c, bounds, xy, levels]);
  useEffect(() => {
    filterPins.current(floor);
  }, [floor]);
  function focusGoal(p: Pin, number: number) {
    const id = p.level || "";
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
          {[
            [exits, setExits, "脱出候補"],
            [doors, setDoors, "鍵の場所"],
            [route, setRoute, "巡回順"],
          ].map(([on, set, title]) => (
            <button
              key={String(title)}
              aria-pressed={!!on}
              className={on ? "on" : ""}
              onClick={() => typeof set === "function" && set(!on)}
            >
              {String(title)}
            </button>
          ))}
          {area.wiki && (
            <button onClick={() => external(area.wiki)}>
              Wiki <ExternalLink size={13} />
            </button>
          )}
        </div>
      )}
      <div className="surface" data-floor={floor || undefined}>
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
            {msg || chosen?.label + "の背景なし · ピンのみ切替"}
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
      {!compact && (
        <>
          <p className="hint">
            {showFloors && (
              <>
                全階表示でピンを押すと推定階を表示します。緑の点は目標のある階です。階不明のピンはどの階にも残ります。
                <br />
              </>
            )}
            番号は巡回の参考順です。重なる番号は実際の地点と実線で結んでいます。
          </p>
          {data.map((a, i) => (
            <button
              className="goal-link"
              key={i}
              onClick={() => focusGoal(a, i + 1)}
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
