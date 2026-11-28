"use client";

import Link from "next/link";
import useSWR from "swr";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Map as MlMap } from "maplibre-gl";
import { ChevronsDown, Layers, LocateFixed, Orbit, Plus, Satellite } from "lucide-react";
import { LiveEarth } from "@/components/map";
import { usePopupRenderer } from "@/components/map/usePopup";
import { DAY_SPACE, NIGHT_SPACE, Stars } from "@/components/SpaceBackdrop";
import { CATEGORIES, type Category } from "@/lib/categories";
import { DEFAULT_CENTER, fetcher, getPosition } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import { sunAltitude } from "@/lib/sun";
import { rememberLocation, useTheme } from "@/lib/theme";
import type { Report } from "@/lib/types";

type Stats = { summary: { open: number; fixedWeek: number } };

const STREET_ZOOM = 15.2;
const DOT_ZOOM = 10.5;
const PIN_ZOOM = 14.5;

// Same maths as the map's hero view (kept here so the page can fade things by zoom without importing MapLibre).
const heroZoom = (h: number) => Math.log2((2 * Math.PI * 0.6 * h) / 512);
const heroPadding = (h: number) => ({ top: Math.round(h * 0.84), bottom: 0, left: 0, right: 0 });

function SunLine() {
  const { t, lang } = useI18n();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const tm = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(tm);
  }, []);
  if (!now) return <span className="opacity-0">.</span>;
  const alt = sunAltitude(DEFAULT_CENTER[0], DEFAULT_CENTER[1], now);
  const time = now.toLocaleTimeString(lang === "en" ? "en-IN" : `${lang}-IN`, { hour: "numeric", minute: "2-digit" });
  return (
    <span>
      {alt > 6 ? "☀️" : alt > -3 ? "🌇" : "🌙"} {time} · {alt > 6 ? t("home.sunUp") : alt > -3 ? t("home.sunLow") : t("home.sunDown")}
    </span>
  );
}

/**
 * One Earth, from space to your street. The background planet IS the map: scroll to zoom into it,
 * drag to turn it. Problems appear as you get close (dots over the city, photo pins at street level).
 */
export default function Home() {
  const { t } = useI18n();
  const L = labels(t);
  const { phase } = useTheme();
  const night = phase === "night";
  const map = useRef<MlMap | null>(null);
  const [base, setBase] = useState<"streets" | "satellite">("satellite");
  const [cats, setCats] = useState<Category[]>([]);
  // Zoom changes every frame while gliding, so the fade is applied straight to the DOM;
  // React only re-renders when something actually switches (controls shown, zoom band changed).
  const [band, setBand] = useState<0 | 1 | 2>(0); // 0: planet/region, 1: city dots, 2: street pins
  const [controls, setControls] = useState(false);
  const [hz, setHz] = useState(2);
  const titleRef = useRef<HTMLDivElement>(null);
  const diveRef = useRef<HTMLButtonElement>(null);
  const [bounds, setBounds] = useState<{ s: number; w: number; n: number; e: number } | null>(null);
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);

  const { data } = useSWR<{ reports: Report[] }>("/api/reports?resolvedDays=3", fetcher, { refreshInterval: 30_000 });
  const { data: stats } = useSWR<Stats>("/api/stats", fetcher, { refreshInterval: 60_000 });
  const reports = useMemo(() => (data?.reports ?? []).filter((r) => !cats.length || cats.includes(r.category)), [data, cats]);
  const renderPopup = usePopupRenderer();
  const inView = useMemo(
    () => (bounds ? reports.filter((r) => r.lat >= bounds.s && r.lat <= bounds.n && r.lng >= bounds.w && r.lng <= bounds.e).length : 0),
    [reports, bounds],
  );

  // A fixed, full-screen stage: the wheel zooms the planet instead of scrolling the page.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setHz(heroZoom(window.innerHeight));
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const zoomRef = useRef(0);
  const applyZoom = useCallback((z: number) => {
    zoomRef.current = z;
    const h0 = heroZoom(window.innerHeight);
    const depth = Math.min(Math.max((z - h0) / 1.2, 0), 1);
    const title = titleRef.current;
    if (title) {
      title.style.opacity = String(1 - depth);
      title.style.transform = `translate3d(0, ${-depth * 30}px, 0)`;
      title.style.visibility = depth >= 1 ? "hidden" : "visible";
    }
    const dive = diveRef.current;
    if (dive) {
      dive.style.opacity = String(Math.max(0, 1 - depth * 2));
      dive.style.pointerEvents = depth > 0.4 ? "none" : "auto";
    }
    setControls(z > h0 + 1.6);
    setBand(z < DOT_ZOOM ? 0 : z < PIN_ZOOM ? 1 : 2);
  }, []);
  const onZoom = applyZoom;

  const onBounds = useCallback((b: { s: number; w: number; n: number; e: number }, c: [number, number], z: number) => {
    setBounds(b);
    setCenter(c);
    applyZoom(z);
  }, [applyZoom]);

  const setMap = useCallback((m: MlMap) => (map.current = m), []);

  const diveToCity = useCallback((to: [number, number] = DEFAULT_CENTER) => {
    map.current?.flyTo({
      center: [to[1], to[0]],
      zoom: STREET_ZOOM,
      pitch: 52,
      bearing: -18,
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      duration: 7000,
      curve: 1.6,
      essential: true,
    });
  }, []);

  const backToSpace = useCallback(() => {
    const m = map.current;
    if (!m) return;
    const h = m.getContainer().clientHeight;
    const c = m.getCenter();
    m.flyTo({ center: [c.lng, c.lat * 0.5], zoom: heroZoom(h), pitch: 0, bearing: 0, padding: heroPadding(h), duration: 4500, curve: 1.6, essential: true });
  }, []);

  const hzRef = useRef(hz);
  hzRef.current = hz;

  // Keyboard: ↓ / Enter dives in, Esc rises back out.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") backToSpace();
      if ((e.key === "ArrowDown" || e.key === "Enter") && zoomRef.current < hzRef.current + 1) diveToCity();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backToSpace, diveToCity]);

  async function locate() {
    try {
      const p = await getPosition();
      rememberLocation(p);
      diveToCity(p);
    } catch {
      /* location refused: stay where we are */
    }
  }

  const showControls = controls;
  const s = stats?.summary;

  return (
    <div className="fixed inset-0 z-0">
      <div className="absolute inset-0 transition-[background] duration-1000" style={{ background: night ? NIGHT_SPACE : DAY_SPACE }} />
      <Stars show={night && !controls} />

      {/* The one and only Earth */}
      <div className="absolute inset-0">
      <LiveEarth
        className="h-full w-full"
        hero
        center={DEFAULT_CENTER}
        zoom={2}
        tilt={false}
        base={base}
        night={night}
        reports={reports}
        renderPopup={renderPopup}
        onZoom={onZoom}
        onBoundsChange={onBounds}
        onMap={setMap}
      />
      </div>

      {/* Title over space: fades away as you zoom in. No boxes. */}
      <div
        ref={titleRef}
        className="pointer-events-none absolute inset-x-0 top-0 text-white will-change-[opacity,transform]"
      >
        <div className="mx-auto max-w-7xl px-5 pt-24 sm:px-8 sm:pt-28">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-white/75">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            {t("stage.kicker")}
          </p>
          <h1 className="mt-4 max-w-3xl text-balance text-4xl font-extrabold leading-[1.05] tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.5)] sm:text-6xl">
            {t("stage.title")}
          </h1>
          <p className="mt-4 max-w-xl text-pretty text-sm leading-relaxed text-white/80 sm:text-base">{t("stage.sub")}</p>
          <p className="mt-4 text-xs font-medium text-white/70 sm:text-sm">
            <SunLine />
            {s && (
              <span className="ml-3 whitespace-nowrap">
                · <b className="text-white">{s.open}</b> {t("home.open")} · <b className="text-white">{s.fixedWeek}</b> {t("home.fixedWeek")}
              </span>
            )}
          </p>
        </div>
      </div>
      <button
        ref={diveRef}
        type="button"
        onClick={() => diveToCity()}
        className="absolute bottom-24 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 text-xs font-semibold uppercase tracking-[0.2em] text-white/90 drop-shadow md:bottom-10"
      >
        {t("stage.dive")}
        <ChevronsDown className="animate-bounce" size={22} />
      </button>

      {/* Map controls: only once you're down near the ground */}
      <div className={`transition-opacity duration-500 ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <div className="absolute left-3 right-3 top-[4.75rem] z-10 flex flex-wrap items-center gap-2 sm:left-4 sm:right-auto">
          <button onClick={backToSpace} className="btn bg-black/60 px-3.5 py-2 text-white shadow-lift hover:bg-black/75">
            <Orbit size={16} /> {t("stage.back")}
          </button>
          <div className="flex overflow-hidden rounded-full bg-black/60 p-1 shadow-lift" role="group" aria-label="Base map">
            <button onClick={() => setBase("streets")} className={`btn px-3 py-1.5 ${base === "streets" ? "bg-white text-black" : "text-white/80"}`}>
              <Layers size={15} /> {t("map.streets")}
            </button>
            <button onClick={() => setBase("satellite")} className={`btn px-3 py-1.5 ${base === "satellite" ? "bg-white text-black" : "text-white/80"}`}>
              <Satellite size={15} /> {t("map.satellite")}
            </button>
          </div>
          <button onClick={locate} className="btn bg-black/60 px-3 py-2 text-white shadow-lift hover:bg-black/75" title={t("map.locate")}>
            <LocateFixed size={16} />
          </button>
        </div>
        <div className="no-scrollbar absolute left-3 right-3 top-[8.4rem] z-10 flex gap-1.5 overflow-x-auto sm:left-4 sm:right-auto">
          {CATEGORIES.map((c) => {
            const on = cats.includes(c.key);
            return (
              <button
                key={c.key}
                onClick={() => setCats((x) => (on ? x.filter((k) => k !== c.key) : [...x, c.key]))}
                className={`chip shrink-0 border-transparent ${on ? "text-white shadow" : "bg-black/55 text-white/90"}`}
                style={on ? { background: c.color } : undefined}
                aria-pressed={on}
              >
                {c.emoji} {L.catShort(c.key)}
              </button>
            );
          })}
        </div>
        <Link
          href={`/report/new?lat=${center[0].toFixed(5)}&lng=${center[1].toFixed(5)}`}
          className="btn-primary absolute right-3 top-[4.75rem] z-10 hidden px-5 py-2.5 shadow-lift sm:inline-flex"
        >
          <Plus size={18} /> {t("map.reportHere")}
        </Link>
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-10 -translate-x-1/2 md:bottom-6">
          <p className="whitespace-nowrap rounded-full bg-black/65 px-4 py-2 text-xs font-semibold text-white shadow-lift">
            {band === 0
              ? `🔭 ${t("stage.zoomMore")}`
              : inView === 0
                ? `🌿 ${t("stage.noneInView")}`
                : `📍 ${t("stage.inView", { n: inView })}${band === 1 ? ` · ${t("stage.zoomMore")}` : ""}`}
          </p>
        </div>
      </div>
    </div>
  );
}
