"use client";

import { useEffect, useRef, useState } from "react";
import { Map as MlMap, Marker, NavigationControl, Popup, setWorkerUrl, type StyleSpecification, type GeoJSONSource } from "maplibre-gl";
import { CATEGORY_MAP, type Category } from "@/lib/categories";
import { nightPolygon } from "@/lib/sun";
import type { Report } from "@/lib/types";

/* ------------------------------------------------------------------ */
/*  Base maps (all free and legal)                                      */
/* ------------------------------------------------------------------ */

const STYLE_DAY = "https://tiles.openfreemap.org/styles/liberty";
const STYLE_NIGHT = "https://tiles.openfreemap.org/styles/dark";

export type BaseMap = "streets" | "satellite";

/**
 * Satellite imagery source. Sharpest option first:
 *  - MapTiler (free key, 100k loads/month): NEXT_PUBLIC_MAPTILER_KEY
 *  - Esri World Imagery (free ArcGIS Location Platform key): NEXT_PUBLIC_ESRI_API_KEY
 *  - fallback, no key: EOX Sentinel-2 cloudless 2024 (CC BY-NC-SA 4.0, ~10 m detail)
 */
function satelliteSource() {
  const mt = process.env.NEXT_PUBLIC_MAPTILER_KEY;
  const esri = process.env.NEXT_PUBLIC_ESRI_API_KEY;
  if (mt)
    return {
      tiles: [`https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${mt}`],
      maxzoom: 20,
      attribution: '<a href="https://www.maptiler.com/copyright/">© MapTiler</a> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    };
  if (esri)
    return {
      tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${esri}`],
      maxzoom: 19,
      attribution: "Powered by Esri · Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    };
  return {
    tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg"],
    maxzoom: 15,
    attribution:
      '<a href="https://s2maps.eu">Sentinel-2 cloudless 2024</a> by <a href="https://eox.at">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2024)',
  };
}

/** True when a satellite source with street-level detail (MapTiler / Esri key) is configured. */
const SHARP_IMAGERY = !!(process.env.NEXT_PUBLIC_MAPTILER_KEY || process.env.NEXT_PUBLIC_ESRI_API_KEY);
/** Without a key the free photo ends at ~10 m/pixel: from here sharp vector streets take over. */
const CRISP_FROM = 15.1;
const CRISP_FULL = 16.1;
const fadeIn = (to = 1) => ["interpolate", ["linear"], ["zoom"], CRISP_FROM, 0, CRISP_FULL, to] as never;

let libertyCache: Promise<StyleSpecification> | null = null;
function liberty() {
  libertyCache ??= fetch(STYLE_DAY).then((r) => r.json());
  return libertyCache;
}
let darkCache: Promise<StyleSpecification> | null = null;
function darkStyle() {
  darkCache ??= fetch(STYLE_NIGHT).then((r) => r.json());
  return darkCache;
}

/**
 * The real Earth: satellite photo, street names and main roads on top ("hybrid"), like Apple/Google.
 * At night (where you are) the planet shows NASA's city lights while zoomed out, fading into the
 * satellite photo as you get closer to the ground.
 */
async function hybridStyle(night: boolean): Promise<StyleSpecification> {
  const base = await liberty();
  // At night the close-up streets use the dark map's colours.
  const streets = !SHARP_IMAGERY && night ? await darkStyle() : base;
  const keep = base.layers.filter(
    (l) => l.type === "symbol" || (l.type === "line" && /^(road|bridge|tunnel)_(motorway|trunk|primary|secondary|tertiary)/.test(l.id) && !l.id.includes("casing")),
  );
  return {
    ...base,
    name: "streetsync-earth",
    sources: {
      ...base.sources,
      sat: { type: "raster", tileSize: 256, ...satelliteSource() },
      lights: {
        type: "raster",
        tiles: ["/api/earth/{z}/{y}/{x}.png"],
        tileSize: 256,
        maxzoom: 8,
        attribution: '<a href="https://earthobservatory.nasa.gov/features/NightLights">NASA Black Marble</a>',
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#020617" } },
      {
        id: "sat",
        type: "raster",
        source: "sat",
        paint: night
          ? // Night: a dim, moonlit planet under the city lights, brightening as you descend to the street.
            { "raster-fade-duration": 250, "raster-brightness-max": ["interpolate", ["linear"], ["zoom"], 0, 0.5, 7, 0.55, 10, 1] as never, "raster-saturation": -0.25 }
          : { "raster-fade-duration": 250 },
      },
      // Free imagery runs out of detail at street level: blend into crisp vector streets instead of blur.
      ...(SHARP_IMAGERY
        ? []
        : streets.layers
            .filter((l) => (l.type === "background" || l.type === "fill" || l.type === "line") && !keep.includes(l))
            .filter((l) => !("source" in l) || l.source === "openmaptiles")
            .map((l) =>
              l.type === "background"
                ? { ...l, id: `crisp-${l.id}`, paint: { ...l.paint, "background-opacity": fadeIn() } }
                : l.type === "fill"
                  ? { ...l, id: `crisp-${l.id}`, minzoom: Math.max(l.minzoom ?? 0, CRISP_FROM - 0.1), paint: { ...l.paint, "fill-opacity": fadeIn(), "fill-antialias": true } }
                  : { ...l, id: `crisp-${l.id}`, minzoom: Math.max(l.minzoom ?? 0, CRISP_FROM - 0.1), paint: { ...l.paint, "line-opacity": fadeIn() } },
            )),
      ...(night
        ? [
            {
              id: "lights",
              type: "raster" as const,
              source: "lights",
              maxzoom: 10,
              paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 0, 0.78, 6, 0.72, 9.5, 0] as never, "raster-contrast": 0.35, "raster-fade-duration": 250 },
            },
          ]
        : []),
      ...keep.map((l) =>
        l.type === "line"
          ? { ...l, minzoom: Math.max(l.minzoom ?? 0, 9), paint: { ...l.paint, "line-opacity": 0.55 } }
          : l.type === "symbol"
            ? // No labels on the planet view: the Earth should look like the Earth, not a map.
              { ...l, minzoom: Math.max(l.minzoom ?? 0, 4.5), paint: { ...l.paint, "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.4 } }
            : l,
      ),
    ],
  } as StyleSpecification;
}

async function resolveStyle(base: BaseMap, night: boolean): Promise<string | StyleSpecification> {
  if (base === "satellite") return hybridStyle(night);
  return night ? STYLE_NIGHT : STYLE_DAY;
}

let workerSet = false;
function ensureWorker() {
  if (!workerSet) {
    setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
    workerSet = true;
  }
}

/** Globe projection, atmosphere, the live night shadow and 3D buildings. */
function decorate(map: MlMap, opts: { night: boolean; satellite: boolean }) {
  try {
    map.setProjection({ type: "globe" });
    map.setSky({
      "sky-color": opts.night ? "#020617" : "#7cc4ff",
      "horizon-color": opts.night ? "#1d4ed8" : "#dbeefe",
      "fog-color": opts.night ? "#020617" : "#eaf5ff",
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 5, 0.9, 9, 0],
    });
  } catch {
    /* older GPUs: fall back to flat map */
  }
  const style = map.getStyle() as StyleSpecification;
  // 3D buildings: always on the street map; on satellite only when the photo isn't sharp enough on its own.
  if ((!opts.satellite || !SHARP_IMAGERY) && style.sources.openmaptiles && !map.getLayer("ss-buildings")) {
    if (map.getLayer("building-3d")) map.removeLayer("building-3d");
    map.addLayer({
      id: "ss-buildings",
      type: "fill-extrusion",
      source: "openmaptiles",
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-extrusion-color": opts.night ? "#1e2d27" : "#e9e3d7",
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": opts.satellite ? fadeIn(0.92) : 0.9,
      },
    });
  }
  // Real-time night side of the planet, visible while zoomed out.
  if (!map.getSource("ss-night")) {
    map.addSource("ss-night", { type: "geojson", data: nightPolygon() });
    map.addLayer({
      id: "ss-night",
      type: "fill",
      source: "ss-night",
      maxzoom: 8,
      paint: { "fill-color": "#020617", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 0, opts.night ? 0.25 : 0.6, 7.5, 0] },
    });
  }
  if (!map.getSource("dark-spots")) {
    map.addSource("dark-spots", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "dark-spots-glow",
      type: "circle",
      source: "dark-spots",
      paint: {
        "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 12, 8, 16, 60, 18, 220],
        "circle-color": "#ef4444",
        "circle-opacity": 0.28,
        "circle-blur": 0.7,
        "circle-stroke-color": "#fbbf24",
        "circle-stroke-width": 1.5,
        "circle-stroke-opacity": 0.7,
      },
    });
  }
}

/* ------------------------------------------------------------------ */
/*  Pins: crisp line icons, real photo thumbnails, exact tip position   */
/* ------------------------------------------------------------------ */

const ICONS: Record<Category, string> = {
  flood:
    '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  streetlight:
    '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  power: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  garbage: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  animal:
    '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
};

export function iconSvg(c: Category, size = 18, color = "white") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[c]}</svg>`;
}

/** Builds a pin with DOM APIs only (no HTML strings with report data in them). */
function pinEl(r: Report, onClick: () => void) {
  const c = CATEGORY_MAP[r.category];
  const ring = r.state === "resolved" ? "#16a35f" : c.color;
  const el = document.createElement("button");
  el.type = "button";
  el.className = `ss-pin ${r.state === "stale" || r.state === "disputed" ? "is-faded" : ""} ${r.state === "active" && r.severity === 3 ? "is-urgent" : ""}`;
  el.setAttribute("aria-label", r.title);
  el.style.setProperty("--ring", ring);
  const head = document.createElement("span");
  head.className = "ss-pin-head";
  if (r.photoId && /^[0-9a-f-]{36}$/i.test(r.photoId)) {
    const img = document.createElement("img");
    img.src = `/api/photos/${r.photoId}`;
    img.alt = "";
    img.loading = "lazy";
    head.append(img);
  } else {
    const icon = document.createElement("span");
    icon.className = "ss-pin-icon";
    icon.style.background = c.color;
    icon.innerHTML = iconSvg(r.category, 18); // static, trusted SVG
    head.append(icon);
  }
  const badge = document.createElement("span");
  badge.className = "ss-pin-badge";
  if (r.state === "resolved") {
    badge.style.background = "#16a35f";
    badge.textContent = "✓";
    head.append(badge);
  } else if (r.severity === 3) {
    badge.style.background = "#e11d48";
    badge.textContent = "!";
    head.append(badge);
  } else if (r.photoId) {
    badge.style.background = c.color;
    badge.innerHTML = iconSvg(r.category, 10);
    head.append(badge);
  }
  const tip = document.createElement("span");
  tip.className = "ss-pin-tip";
  const dot = document.createElement("span");
  dot.className = "ss-pin-dot";
  el.append(head, tip, dot);
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

/**
 * The big-planet view: a globe about 1.2 screen-heights across whose top edge sits a third of
 * the way down the screen. `zoomedIn` (zoom levels above that view) slides it back to the centre.
 */
export function heroZoom(heightPx: number) {
  const radius = 0.6 * heightPx;
  return Math.log2((2 * Math.PI * radius) / 512);
}
export function heroPadding(heightPx: number, zoomedIn: number) {
  const t = Math.min(Math.max(zoomedIn / 1.4, 0), 1);
  return { top: Math.round(heightPx * 0.84 * (1 - t)), bottom: 0, left: 0, right: 0 };
}

/** Below this zoom nothing is drawn (planet / region view stays clean). */
export const DOT_ZOOM = 10.5;
/** From this zoom each problem gets its full photo pin. In between: small glowing dots. */
export const PIN_ZOOM = 14.5;

/* ------------------------------------------------------------------ */
/*  Main live map                                                       */
/* ------------------------------------------------------------------ */

export function ReportsMap({
  reports,
  center,
  zoom,
  night = false,
  base = "streets",
  tilt = true,
  flyIn = false,
  highlightId,
  selectedId,
  flyTarget,
  onBoundsChange,
  onSelect,
  renderPopup,
  onMap,
  onZoom,
  hero = false,
  spin = hero,
  interactive = true,
  className,
}: {
  reports: Report[];
  center: [number, number];
  zoom: number;
  night?: boolean;
  base?: BaseMap;
  tilt?: boolean;
  /** Start as a globe and glide down to the city, Apple-Maps style. */
  flyIn?: boolean;
  highlightId?: string | null;
  selectedId?: string | null;
  flyTarget?: [number, number] | null;
  onBoundsChange?: (b: { s: number; w: number; n: number; e: number }, center: [number, number], zoom: number) => void;
  onSelect?: (id: string) => void;
  /** Hover card for a problem (built with DOM APIs, see popup.ts). */
  renderPopup?: (r: Report) => HTMLElement;
  /** Gives the caller the map for camera moves. */
  onMap?: (map: MlMap) => void;
  interactive?: boolean;
  /** Called on every zoom change (for fading overlays). */
  onZoom?: (z: number) => void;
  /** Start as a big planet low on the screen (home / login backgrounds). */
  hero?: boolean;
  /** Slowly turn the planet while nobody is touching it (only when zoomed out). */
  spin?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  const markers = useRef(new Map<string, { m: Marker; el: HTMLElement; key: string }>());
  const cb = useRef({ onBoundsChange, onSelect, renderPopup, onMap, onZoom });
  cb.current = { onBoundsChange, onSelect, renderPopup, onMap, onZoom };
  const spinRef = useRef(spin);
  spinRef.current = spin;
  const opts = useRef({ night, base });
  const reportsRef = useRef(reports);
  reportsRef.current = reports;
  const pop = useRef<{ popup: Popup; id: string | null; hide: ReturnType<typeof setTimeout> | null } | null>(null);

  /** Show the hover card for a report (desktop hover, or tap on touch screens). */
  const showPopup = (r: Report) => {
    const map = mapRef.current;
    const build = cb.current.renderPopup;
    if (!map || !build) return;
    if (!pop.current) {
      const popup = new Popup({ closeButton: false, closeOnClick: true, maxWidth: "300px", offset: { bottom: [0, -54], top: [0, 8], left: [12, -30], right: [-12, -30] } as never, className: "ss-popup" });
      pop.current = { popup, id: null, hide: null };
      const el = popup.getElement;
      popup.on("open", () => {
        const node = el.call(popup);
        node?.addEventListener("mouseenter", () => pop.current?.hide && clearTimeout(pop.current.hide));
        node?.addEventListener("mouseleave", () => schedulePopupHide());
      });
    }
    const p = pop.current;
    if (p.hide) clearTimeout(p.hide);
    if (p.id === r.id && p.popup.isOpen()) return;
    p.id = r.id;
    const zoomedIn = map.getZoom() >= PIN_ZOOM;
    p.popup.setOffset(zoomedIn ? ({ bottom: [0, -58], top: [0, 6], left: [14, -30], right: [-14, -30] } as never) : 12);
    p.popup.setLngLat([r.lng, r.lat]).setDOMContent(build(r)).addTo(map);
  };
  const schedulePopupHide = () => {
    const p = pop.current;
    if (!p) return;
    if (p.hide) clearTimeout(p.hide);
    p.hide = setTimeout(() => {
      p.popup.remove();
      p.id = null;
    }, 280);
  };
  const isTouch = () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

  const applyData = () => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const rs = reportsRef.current;
    const pts = {
      type: "FeatureCollection" as const,
      features: rs.map((r) => ({
        type: "Feature" as const,
        properties: { id: r.id, color: r.state === "resolved" ? "#16a35f" : CATEGORY_MAP[r.category].color, urgent: r.severity === 3 && r.state === "active" ? 1 : 0 },
        geometry: { type: "Point" as const, coordinates: [r.lng, r.lat] },
      })),
    };
    (map.getSource("ss-reports") as GeoJSONSource | undefined)?.setData(pts);
    const dark = {
      type: "FeatureCollection" as const,
      features: opts.current.night
        ? rs
            .filter((r) => r.category === "streetlight" && r.status !== "resolved")
            .map((r) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [r.lng, r.lat] } }))
        : [],
    };
    (map.getSource("dark-spots") as GeoJSONSource | undefined)?.setData(dark);
  };

  /** Mid zoom: small glowing dots, no icons or photos. */
  const addDotLayers = (map: MlMap) => {
    if (map.getSource("ss-reports")) return;
    map.addSource("ss-reports", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "ss-dots-glow",
      type: "circle",
      source: "ss-reports",
      minzoom: DOT_ZOOM,
      maxzoom: PIN_ZOOM,
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 6, PIN_ZOOM, 16],
        "circle-blur": 1,
        "circle-opacity": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 0, DOT_ZOOM + 0.6, 0.55],
      },
    });
    map.addLayer({
      id: "ss-dots",
      type: "circle",
      source: "ss-reports",
      minzoom: DOT_ZOOM,
      maxzoom: PIN_ZOOM,
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 2.5, PIN_ZOOM, 6],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 1, PIN_ZOOM, 2],
        "circle-opacity": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 0, DOT_ZOOM + 0.6, 1],
        "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], DOT_ZOOM, 0, DOT_ZOOM + 0.6, 1],
      },
    });
    const find = (id: string) => reportsRef.current.find((r) => r.id === id);
    map.on("mousemove", "ss-dots", (e) => {
      const r = find(e.features?.[0]?.properties.id);
      if (r && !isTouch()) showPopup(r);
    });
    map.on("mouseleave", "ss-dots", () => schedulePopupHide());
    map.on("click", "ss-dots", (e) => {
      const r = find(e.features?.[0]?.properties.id);
      if (!r) return;
      showPopup(r);
      cb.current.onSelect?.(r.id);
    });
    map.on("mouseenter", "ss-dots", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "ss-dots", () => (map.getCanvas().style.cursor = ""));
  };

  /** Photo pins only when you're close enough to see the street. */
  const syncPinVisibility = () => {
    const map = mapRef.current;
    if (!map) return;
    const show = map.getZoom() >= PIN_ZOOM;
    for (const v of markers.current.values()) v.el.style.display = show ? "" : "none";
  };

  // Create the map once.
  useEffect(() => {
    ensureWorker();
    let cancelled = false;
    let map: MlMap | null = null;
    let spinRaf = 0;
    (async () => {
      const style = await resolveStyle(base, night);
      if (cancelled || !box.current) return;
      const h = box.current.clientHeight || window.innerHeight;
      const hz = heroZoom(h);
      map = new MlMap({
        container: box.current,
        style,
        // Hero: start a little east of your city, so the turning planet brings it into view.
        center: hero ? [center[1] + 32, center[0] * 0.5] : [center[1], center[0]],
        zoom: hero ? hz : flyIn ? 1.6 : zoom,
        minZoom: hero ? hz - 0.7 : undefined,
        pitch: hero || flyIn ? 0 : tilt ? 55 : 0,
        bearing: hero || flyIn ? 0 : tilt ? -18 : 0,
        maxPitch: 75,
        interactive,
        attributionControl: { compact: true },
        fadeDuration: 200,
      });
      mapRef.current = map;
      if (hero) map.setPadding(heroPadding(h, 0));
      // Hand the map out right away so buttons work even while tiles are still arriving.
      cb.current.onMap?.(map);
      if (interactive) map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
      map.on("style.load", () => {
        decorate(map!, { night: opts.current.night, satellite: opts.current.base === "satellite" });
        addDotLayers(map!);
        applyData();
      });
      // Moves we make ourselves (spinning, padding) shouldn't be reported as the user moving the map.
      let internal = false;
      let lastTouch = 0;
      const touched = () => (lastTouch = performance.now());
      const emit = () => {
        if (internal) return;
        const b = map!.getBounds();
        const c = map!.getCenter();
        cb.current.onBoundsChange?.({ s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() }, [c.lat, c.lng], map!.getZoom());
      };
      map.on("moveend", emit);
      map.on("zoom", (e) => {
        syncPinVisibility();
        cb.current.onZoom?.(map!.getZoom());
        // Pinch-zoom on phones: slide the planet from low on the screen to the centre as you go in.
        if (!hero || !e.originalEvent?.type.startsWith("touch")) return;
        const ch = box.current?.clientHeight || h;
        const top = heroPadding(ch, map!.getZoom() - heroZoom(ch)).top;
        if (Math.abs((map!.getPadding().top ?? 0) - top) > 1) {
          internal = true;
          map!.setPadding({ top, bottom: 0, left: 0, right: 0 });
          internal = false;
        }
      });

      // Scrolling DOWN flies you INTO the Earth (up takes you back out).
      // One continuous glide: each wheel tick moves a target, and every frame the camera closes a
      // fixed fraction of the gap (frame-rate independent), so there are no stops and restarts.
      if (hero && interactive) {
        map.scrollZoom.disable();
        const glide = { target: map.getZoom(), raf: 0, last: 0, x: 0, y: 0 };
        const step = (now: number) => {
          const m = map!;
          const dt = Math.min((now - glide.last) / 1000, 0.1);
          glide.last = now;
          const z = m.getZoom();
          const gap = glide.target - z;
          if (Math.abs(gap) < 0.002) {
            glide.raf = 0;
            m.fire("moveend"); // let the page update counts once we've settled
            return;
          }
          const next = z + gap * (1 - Math.exp(-dt * 9));
          const ch = box.current?.clientHeight || h;
          const rel = next - heroZoom(ch);
          const opts: Parameters<MlMap["jumpTo"]>[0] = { zoom: next, padding: heroPadding(ch, rel) };
          if (rel > 1.4) {
            // Near the ground: keep the spot under the cursor still, like any map.
            const before = m.unproject([glide.x, glide.y]);
            internal = true;
            m.jumpTo(opts);
            const after = m.unproject([glide.x, glide.y]);
            const c = m.getCenter();
            m.jumpTo({ center: [c.lng + before.lng - after.lng, c.lat + before.lat - after.lat] });
            internal = false;
          } else {
            internal = true;
            m.jumpTo(opts);
            internal = false;
          }
          glide.raf = requestAnimationFrame(step);
        };
        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          const m = map!;
          m.stop(); // cancel any fly-to in progress
          if (!glide.raf) glide.target = m.getZoom();
          const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 600 : e.deltaY;
          // Trackpad pinch arrives as ctrl+wheel with the opposite sign.
          const delta = e.ctrlKey ? -px * 0.012 : Math.sign(px) * Math.min(Math.abs(px), 300) * 0.0032;
          const ch = box.current?.clientHeight || h;
          glide.target = Math.min(Math.max(glide.target + delta, heroZoom(ch) - 0.7), 19.5);
          const r = m.getContainer().getBoundingClientRect();
          glide.x = e.clientX - r.left;
          glide.y = e.clientY - r.top;
          touched();
          if (!glide.raf) {
            glide.last = performance.now();
            glide.raf = requestAnimationFrame(step);
          }
        };
        map.getContainer().addEventListener("wheel", onWheel, { passive: false });
      }

      // Slow, continuous turn of the planet (west to east, like the real Earth) while nobody touches it.
      for (const ev of ["mousedown", "touchstart", "wheel", "dragstart"] as const) map.on(ev, touched);
      let prev = performance.now();
      const turn = (now: number) => {
        spinRaf = requestAnimationFrame(turn);
        const dt = Math.min((now - prev) / 1000, 0.1);
        prev = now;
        if (!spinRef.current || !map || document.hidden || now - lastTouch < 5000 || map.isMoving()) return;
        if (map.getZoom() > heroZoom(box.current?.clientHeight || h) + 0.6) return;
        const c = map.getCenter();
        internal = true;
        map.setCenter([c.lng - 1.6 * dt, c.lat]);
        internal = false;
      };
      // Start turning only after the first complete view, otherwise new tiles keep the map from ever "loading".
      if (hero) {
        const start = () => {
          if (!spinRaf && !cancelled) spinRaf = requestAnimationFrame(turn);
        };
        map.once("load", start);
        setTimeout(start, 9000);
      }

      map.once("load", () => {
        emit();
        syncPinVisibility();
        setReady(true);
        if (flyIn) {
          setTimeout(() => {
            map?.flyTo({ center: [center[1], center[0]], zoom, pitch: tilt ? 58 : 0, bearing: tilt ? -20 : 0, duration: 6500, curve: 1.7, essential: true });
          }, 700);
        }
      });
    })();
    const nightTimer = setInterval(() => {
      (mapRef.current?.getSource("ss-night") as GeoJSONSource | undefined)?.setData(nightPolygon());
    }, 60_000);
    const ms = markers.current;
    return () => {
      cancelled = true;
      cancelAnimationFrame(spinRaf);
      clearInterval(nightTimer);
      ms.forEach((v) => v.m.remove());
      ms.clear();
      pop.current?.popup.remove();
      pop.current = null;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch base map / day-night.
  useEffect(() => {
    const prev = opts.current;
    opts.current = { night, base };
    const map = mapRef.current;
    if (!map || (prev.night === night && prev.base === base)) return;
    let cancelled = false;
    resolveStyle(base, night).then((style) => {
      if (!cancelled) map.setStyle(style, { diff: false });
    });
    return () => {
      cancelled = true;
    };
  }, [night, base]);

  useEffect(() => {
    if (!mapRef.current || flyIn) return;
    mapRef.current.easeTo({ pitch: tilt ? 55 : 0, bearing: tilt ? -18 : 0, duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tilt]);

  useEffect(() => {
    if (flyTarget) mapRef.current?.flyTo({ center: [flyTarget[1], flyTarget[0]], zoom: 17, pitch: 58, speed: 1.1, curve: 1.5 });
  }, [flyTarget]);

  // Sync pins with reports.
  useEffect(() => {
    const map = mapRef.current;
    applyData();
    if (!map) return;
    const seen = new Set<string>();
    for (const r of reports) {
      seen.add(r.id);
      const key = `${r.state}-${r.severity}-${r.photoId}-${r.lat}-${r.lng}-${r.confirms}-${r.denies}`;
      const existing = markers.current.get(r.id);
      if (existing && existing.key === key) continue;
      existing?.m.remove();
      const el = pinEl(r, () => {
        const cur = reportsRef.current.find((x) => x.id === r.id) ?? r;
        if (isTouch()) showPopup(cur);
        else map.easeTo({ center: [r.lng, r.lat], zoom: Math.max(map.getZoom(), 17), pitch: 58, duration: 1100 });
        cb.current.onSelect?.(r.id);
      });
      el.addEventListener("mouseenter", () => {
        if (isTouch()) return;
        showPopup(reportsRef.current.find((x) => x.id === r.id) ?? r);
      });
      el.addEventListener("mouseleave", () => schedulePopupHide());
      const m = new Marker({ element: el, anchor: "bottom", offset: [0, 4] }).setLngLat([r.lng, r.lat]).addTo(map);
      markers.current.set(r.id, { m, el, key });
    }
    for (const [id, v] of markers.current) {
      if (!seen.has(id)) {
        v.m.remove();
        markers.current.delete(id);
      }
    }
    syncPinVisibility();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports, night, ready]);

  useEffect(() => {
    for (const [id, v] of markers.current) {
      v.el.classList.toggle("is-hl", id === highlightId);
      v.el.classList.toggle("is-selected", id === selectedId);
    }
  }, [highlightId, selectedId, reports]);

  return <div ref={box} className={className} />;
}

/* ------------------------------------------------------------------ */
/*  Location picker (report form)                                       */
/* ------------------------------------------------------------------ */

export function LocationPicker({
  value,
  onChange,
  flyTarget,
  others = [],
  base = "streets",
  className,
}: {
  value: [number, number];
  onChange: (p: [number, number]) => void;
  flyTarget?: [number, number] | null;
  others?: Report[];
  base?: BaseMap;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const otherMarkers = useRef<Marker[]>([]);
  const change = useRef(onChange);
  change.current = onChange;
  const baseRef = useRef(base);

  useEffect(() => {
    ensureWorker();
    let map: MlMap | null = null;
    let cancelled = false;
    (async () => {
      const style = await resolveStyle(base, false);
      if (cancelled || !box.current) return;
      map = new MlMap({ container: box.current, style, center: [value[1], value[0]], zoom: 17, pitch: 40, attributionControl: { compact: true } });
      mapRef.current = map;
      map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
      map.on("style.load", () => decorate(map!, { night: false, satellite: baseRef.current === "satellite" }));
      const el = document.createElement("div");
      el.innerHTML = `<svg width="40" height="52" viewBox="0 0 40 52"><path d="M20 0C9 0 0 8.6 0 19.3 0 33.8 20 52 20 52s20-18.2 20-32.7C40 8.6 31 0 20 0Z" fill="#0e8a4e"/><circle cx="20" cy="19" r="8" fill="white"/></svg>`;
      el.style.filter = "drop-shadow(0 6px 8px rgba(0,0,0,.35))";
      pin.current = new Marker({ element: el, anchor: "bottom", draggable: true }).setLngLat([value[1], value[0]]).addTo(map);
      pin.current.on("dragend", () => {
        const p = pin.current!.getLngLat();
        change.current([p.lat, p.lng]);
      });
      map.on("click", (e) => change.current([e.lngLat.lat, e.lngLat.lng]));
    })();
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    baseRef.current = base;
    const map = mapRef.current;
    if (!map) return;
    resolveStyle(base, false).then((s) => map.setStyle(s, { diff: false }));
  }, [base]);

  useEffect(() => {
    pin.current?.setLngLat([value[1], value[0]]);
  }, [value]);

  useEffect(() => {
    if (flyTarget) mapRef.current?.flyTo({ center: [flyTarget[1], flyTarget[0]], zoom: 17.5 });
  }, [flyTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    otherMarkers.current.forEach((m) => m.remove());
    otherMarkers.current = others.map((r) => new Marker({ element: pinEl(r, () => {}), anchor: "bottom" }).setLngLat([r.lng, r.lat]).addTo(map));
  }, [others]);

  return <div ref={box} className={className} />;
}

/* ------------------------------------------------------------------ */
/*  Mini map on a report page: satellite close-up of the exact spot     */
/* ------------------------------------------------------------------ */

export function MiniMap({ report, base = "satellite", className }: { report: Report; base?: BaseMap; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ensureWorker();
    let map: MlMap | null = null;
    let cancelled = false;
    (async () => {
      const style = await resolveStyle(base, false);
      if (cancelled || !box.current) return;
      map = new MlMap({
        container: box.current,
        style,
        center: [report.lng, report.lat],
        zoom: base === "satellite" ? 15.5 : 16.8,
        pitch: 50,
        bearing: -25,
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      map.on("style.load", () => decorate(map!, { night: false, satellite: base === "satellite" }));
      map.addControl(new NavigationControl({ visualizePitch: true, showCompass: true }), "bottom-right");
      new Marker({ element: pinEl(report, () => {}), anchor: "bottom", offset: [0, 4] }).setLngLat([report.lng, report.lat]).addTo(map);
      map.once("load", () => map?.easeTo({ bearing: 25, duration: 8000 }));
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [report.id, report.lat, report.lng, report.photoId, report.state, base, report]);
  return <div ref={box} className={className} />;
}
