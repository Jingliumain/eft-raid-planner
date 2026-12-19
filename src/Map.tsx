import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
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
type Pin = Point & { label: string; index: number };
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
  const layers = (g?.layers || []).filter((x) => x.svgLayer);
  const data = useMemo(() => {
    const points: Pin[] = [];
    entries.forEach(({ task, goals }, index) =>
      goals.forEach((o) => {
        for (const p of o.points.filter((p) => p.map === area.id)) {
          const label = task.name + " · " + o.text;
          if (
            !points.some(
              (a) => a.label === label && Math.hypot(p.x - a.x, p.z - a.z) < 4,
            )
          )
            points.push({ ...p, label, index });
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
  }, [entries, area]);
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
    const fit = () =>
      map.fitBounds(bounds, { padding: [12, 12], animate: false });
    reset.current = fit;
    fit();
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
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
          for (const layer of layers) {
            const el = xml.getElementById(layer.svgLayer!);
            if (el)
              el.setAttribute(
                "style",
                layer.svgLayer === floor ? "display:inline" : "display:none",
              );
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
  }, [area.id, compact, g, bounds, floor]);
  useEffect(() => {
    const pins = L.layerGroup().addTo(mapRef.current!);
    const tip = (s: string) => {
      const el = document.createElement("span");
      el.textContent = s;
      return el;
    };
    function dot(
      p: Point,
      color: string,
      label: string,
      value: string,
      size: number,
      dim = false,
    ) {
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.z) ||
        (g?.svgPath && !bounds.pad(0.025).contains(xy(p)))
      )
        return;
      const icon = L.divIcon({
        className: "pin",
        html:
          '<b style="width:' +
          size +
          "px;height:" +
          size +
          "px;background:" +
          color +
          '">' +
          value +
          "</b>",
        iconSize: [size, size],
      });
      L.marker(xy(p), {
        icon,
        opacity: dim ? 0.42 : 1,
        zIndexOffset: size * 100,
      })
        .bindTooltip(tip(label))
        .bindPopup(tip(label))
        .addTo(pins);
    }
    if (exits)
      area.exits
        .filter((e) => e.faction !== "scav")
        .forEach((e) =>
          dot(e.position, "#71dfc2", e.name + " · " + e.faction, "↗", 19),
        );
    if (doors)
      area.locks.forEach((e) =>
        dot(e.position, "#f0f3f4", c.items[e.key]?.name || "施錠扉", "K", 16),
      );
    if (route)
      L.polyline(data.map(xy), {
        color: "#ffe9be",
        weight: 2,
        dashArray: "5 6",
        interactive: false,
      }).addTo(pins);
    data.forEach((p, i) =>
      dot(
        p,
        colors[p.index % colors.length],
        p.label + (p.y != null ? " / 高さ " + p.y.toFixed(1) : ""),
        String(i + 1),
        26,
      ),
    );
    return () => {
      pins.remove();
    };
  }, [area, pointsKey, doors, exits, route, compact, c, bounds, xy]);
  return (
    <div className={"mapwrap " + (compact ? "small" : "")}>
      {!compact && (
        <div className="row wrap">
          <select
            aria-label="階層"
            aria-describedby="floor-help"
            value={floor}
            onChange={(e) => setFloor(e.target.value)}
          >
            <option value="">地上階</option>
            {layers.map((l) => (
              <option key={l.svgLayer} value={l.svgLayer}>
                {l.name}
              </option>
            ))}
          </select>
          <small id="floor-help">背景は選択階・目標ピンは全階</small>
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
      <div className="surface">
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
        {msg && <span className="mapmsg">{msg}</span>}
        <small className="credit">
          © {g?.svgPath ? g.author + " · CC BY-NC-SA 4.0 · " : ""}tarkov.dev
        </small>
      </div>
      {!compact && (
        <>
          <p className="hint">
            番号は目標候補の近い順です。階層を切り替えても全階のピンを表示します。通行可否・脱出条件はゲーム内で確認してください。
          </p>
          {data.map((a, i) => (
            <div className="line" key={i}>
              <b style={{ color: colors[a.index % colors.length] }}>{i + 1}</b>{" "}
              {a.label}
            </div>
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
