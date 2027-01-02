import { useEffect, useState } from "react";
import type L from "leaflet";
import type { Floor } from "./floors";
import type { Geometry } from "./model";
import { floorTiles } from "./tiles";
import { download, get, put, geometryUrl } from "./data";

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

function imageUrl(text: string, levels: Floor[], background?: string) {
  // Render as an inert image. Never attach downloaded markup to the app DOM.
  const xml = new DOMParser().parseFromString(text, "image/svg+xml");
  if (xml.documentElement.localName !== "svg") throw Error();
  for (const layer of levels) {
    if (!layer.svg) continue;
    const el = xml.getElementById(layer.svg);
    if (el) {
      el.style.display = layer.svg === background ? "inline" : "none";
      if (layer.svg === background && el.parentElement === xml.documentElement)
        xml.documentElement.append(el);
    }
  }
  xml.documentElement.setAttribute("preserveAspectRatio", "none");
  return URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(xml)], {
      type: "image/svg+xml",
    }),
  );
}

export async function floorImage(
  path: string,
  levels: Floor[],
  background?: string,
) {
  return imageUrl(await loadSvg(path), levels, background);
}

type Mark = { point: L.LatLng; level?: string; color: string; number?: number };

// v0.2.1 kept per-floor paths but did not store the tile transform.
// Reuse the current metadata only when it still describes the same map.
function useTileSource(geometry: Geometry) {
  const [source, setSource] = useState(geometry);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (
      !online ||
      geometry.transform ||
      !geometry.layers?.some((l) => l.tilePath)
    )
      return;
    let alive = true;
    void download(geometryUrl)
      .then((text) => {
        const current: Geometry | undefined = JSON.parse(text)
          .flatMap((a: { maps: Geometry[] }) => a.maps)
          .find(
            (g: Geometry) =>
              g.svgPath === geometry.svgPath &&
              g.coordinateRotation === geometry.coordinateRotation &&
              g.layers?.some(
                (l) =>
                  l.tilePath &&
                  geometry.layers?.some((old) => old.tilePath === l.tilePath),
              ),
          );
        if (alive && current) setSource(current);
      })
      .catch(() => {
        /* The saved SVG is available offline. */
      });
    return () => {
      alive = false;
    };
  }, [geometry, online]);
  return { source, online, fallback: () => setOnline(false) };
}

export function FloorMaps({
  geometry,
  path,
  levels,
  selected,
  choose,
  bounds,
  frame,
  marks,
}: {
  geometry: Geometry;
  path?: string;
  levels: Floor[];
  selected: string;
  choose: (level: string) => void;
  bounds: L.LatLngBounds;
  frame: L.LatLngBounds;
  marks: Mark[];
}) {
  const { source, online, fallback } = useTileSource(geometry);
  const tiles = online ? floorTiles(source, levels, frame) : undefined;
  const needsSvg = levels.some((l) => !tiles?.has(l.id));
  const [images, setImages] = useState<Map<string, string>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!needsSvg || !path) return;
    let alive = true;
    const urls = new Map<string, string>();
    setImages(undefined);
    setError(false);
    void loadSvg(path)
      .then((text) => {
        if (!alive) return;
        for (const f of levels) {
          const key = f.svg || "";
          if (!urls.has(key)) urls.set(key, imageUrl(text, levels, f.svg));
        }
        setImages(urls);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [path, levels, needsSvg]);
  const width = frame.getEast() - frame.getWest();
  const height = frame.getNorth() - frame.getSouth();
  const left = frame.getWest() - bounds.getWest(),
    top = bounds.getNorth() - frame.getNorth();
  const visible = marks.filter((m) => frame.contains(m.point));
  return (
    <div role="group" className="floor-maps" aria-label="階別図">
      <strong>
        階別図 <small>中央の枠内</small>
      </strong>
      {(error || !path) && !tiles ? (
        <p>階別図を取得できません。通信状態を確認してください。</p>
      ) : (
        levels.map((f) => {
          const local = visible.filter((m) => m.level === f.id);
          const numbers = local.flatMap((m) => (m.number ? [m.number] : []));
          const img = images?.get(f.svg || "");
          const layer = tiles?.get(f.id);
          const parts =
            path && layer && f.layer
              ? [...tiles!.get("ground")!, ...layer]
              : layer;
          return (
            <button
              key={f.id}
              aria-label={f.label + "の階別図"}
              aria-pressed={selected === f.id}
              onClick={() => choose(f.id)}
            >
              <svg aria-hidden="true" viewBox={[0, 0, width, height].join(" ")}>
                {!parts && img && (
                  <image
                    x={-left}
                    y={-top}
                    href={img}
                    width={bounds.getEast() - bounds.getWest()}
                    height={bounds.getNorth() - bounds.getSouth()}
                    preserveAspectRatio="none"
                  />
                )}
                {parts?.map((t) => (
                  <image
                    key={t.url}
                    href={t.url}
                    x={t.x}
                    y={t.y}
                    width={t.width}
                    height={t.height}
                    preserveAspectRatio="none"
                    onError={fallback}
                  />
                ))}
                {local.map((m, i) => (
                  <circle
                    key={i}
                    cx={m.point.lng - frame.getWest()}
                    cy={frame.getNorth() - m.point.lat}
                    r={width * (m.number ? 0.028 : 0.017)}
                    fill={m.color}
                    stroke="#0a111b"
                    strokeWidth={width * 0.009}
                  />
                ))}
              </svg>
              <span>{f.label}</span>
              {numbers.length > 0 && (
                <b>{numbers.map((n) => "#" + n).join(" ")}</b>
              )}
              {!parts && f.layer && !f.svg && <small>地上図で代用</small>}
            </button>
          );
        })
      )}
    </div>
  );
}
