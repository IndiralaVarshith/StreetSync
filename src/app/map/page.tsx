"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { ArrowRight, BadgeCheck, Box, Globe2, Layers, LocateFixed, MapPin, Moon, Plus, Satellite, Square, Sun, X } from "lucide-react";
import { ReportsMap } from "@/components/map";
import { usePopupRenderer } from "@/components/map/usePopup";
import PhotoGallery, { type Photo } from "@/components/PhotoGallery";
import { CategoryIcon, Empty, ReportCard, SeverityBadge, StateBadge } from "@/components/ui";
import { CATEGORIES, CATEGORY_MAP, type Category } from "@/lib/categories";
import { DEFAULT_CENTER, DEFAULT_ZOOM, fetcher, getPosition } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import { rememberLocation, useTheme } from "@/lib/theme";
import type { Report } from "@/lib/types";

export default function MapPage() {
  return (
    <Suspense>
      <LiveMap />
    </Suspense>
  );
}

function Selected({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, timeAgo } = useI18n();
  const L = labels(t);
  const { data } = useSWR<{ report: Report; reporterName: string; departments: { name: string }[] }>(`/api/reports/${id}`, fetcher);
  const { data: ph } = useSWR<{ photos: Photo[] }>(`/api/reports/${id}/photos`, fetcher);
  if (!data) return <div className="card h-48 animate-pulse" />;
  const r = data.report;
  const c = CATEGORY_MAP[r.category];
  return (
    <div className="card animate-rise overflow-hidden">
      <div className="h-1.5" style={{ background: c.color }} />
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <CategoryIcon category={r.category} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold" style={{ color: c.color }}>
              {L.cat(r.category)} · {L.sub(r.subtype)}
            </p>
            <p className="font-extrabold leading-snug">{r.title}</p>
          </div>
          <button onClick={onClose} className="btn-ghost -mr-2 -mt-1 px-2" aria-label={t("map.close")}>
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <StateBadge state={r.state} />
          <SeverityBadge severity={r.severity} />
          <span className="text-forest/60">
            {t("c.by", { name: data.reporterName })} · {timeAgo(r.createdAt)}
          </span>
        </div>
        <p className="flex gap-1.5 text-xs text-forest/65">
          <MapPin size={14} className="mt-0.5 shrink-0 text-brand-600" />
          {r.address || `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}`}
          <span className="ml-auto shrink-0 font-mono text-[10px] text-forest/40">
            {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
          </span>
        </p>
        {data.departments[0] && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-sky-800">
            <BadgeCheck size={14} /> {data.departments.map((d) => d.name).join(", ")}
          </p>
        )}
        <div>
          <p className="mb-1.5 text-xs font-bold text-forest/70">📸 {t("ph.count", { n: ph?.photos.length ?? 0 })}</p>
          {ph && ph.photos.length > 0 ? <PhotoGallery photos={ph.photos} compact /> : <p className="text-xs text-forest/50">{t("map.noPhotos")}</p>}
        </div>
        <p className="text-xs text-forest/60">👥 {t("rd.neighbours", { n: r.confirms, m: r.denies })}</p>
        <Link href={`/reports/${r.id}`} className="btn-primary w-full">
          {t("ph.open")} <ArrowRight size={16} />
        </Link>
      </div>
    </div>
  );
}

function LiveMap() {
  const params = useSearchParams();
  const { t } = useI18n();
  const { phase } = useTheme();
  const L = labels(t);
  const initialCat = params.get("category") as Category | null;
  const [selected, setSelected] = useState<Category[]>(initialCat ? [initialCat] : []);
  const [nightOverride, setNightOverride] = useState<boolean | null>(params.get("night") === "1" ? true : null);
  const night = nightOverride ?? phase === "night";
  const [base, setBase] = useState<"streets" | "satellite">("streets");
  const [tilt, setTilt] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [bounds, setBounds] = useState<string | null>(null);
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [fly, setFly] = useState<[number, number] | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locErr, setLocErr] = useState("");
  const [flyIn] = useState(() => params.get("fly") === "1");
  const renderPopup = usePopupRenderer();

  useEffect(() => setNightOverride(params.get("night") === "1" ? true : null), [phase, params]);

  const query = new URLSearchParams();
  if (selected.length) query.set("category", selected.join(","));
  if (bounds) query.set("bounds", bounds);
  query.set("resolvedDays", showResolved ? "7" : "0");
  const { data, isLoading } = useSWR<{ reports: Report[] }>(`/api/reports?${query}`, fetcher, { refreshInterval: 20000, keepPreviousData: true });
  const reports = useMemo(() => data?.reports ?? [], [data]);

  const onBounds = useCallback((b: { s: number; w: number; n: number; e: number }, c: [number, number], z: number) => {
    setCenter(c);
    if (z < 9) return setBounds(null); // globe view: show everything
    const padLat = (b.n - b.s) * 0.3;
    const padLng = (b.e - b.w) * 0.3;
    const f = (n: number) => n.toFixed(3);
    setBounds([f(b.s - padLat), f(b.w - padLng), f(b.n + padLat), f(b.e + padLng)].join(","));
  }, []);

  const toggle = (c: Category) => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

  async function locate() {
    setLocErr("");
    try {
      const p = await getPosition();
      rememberLocation(p);
      setFly(p);
    } catch (e) {
      setLocErr((e as Error).message);
    }
  }

  const sorted = useMemo(() => {
    const rank = { active: 0, in_progress: 1, disputed: 2, stale: 3, resolved: 4 } as const;
    return [...reports].sort((a, b) => rank[a.state] - rank[b.state] || b.severity - a.severity || b.lastActivityAt - a.lastActivityAt);
  }, [reports]);

  return (
    <div className="flex flex-col md:grid md:h-[calc(100dvh-4rem)] md:grid-cols-[420px_1fr]">
      <aside className="order-2 flex flex-col md:order-1 md:overflow-hidden">
        <div className="space-y-3 p-4 pb-2">
          <h1 className="flex items-center gap-2 text-xl font-extrabold">
            <Globe2 size={22} className="text-brand-600" /> {t("map.title")}
          </h1>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setSelected([])} className={`chip ${selected.length === 0 ? "border-deep bg-deep text-white" : "border-brand-900/10 bg-surface"}`}>
              {t("map.all")}
            </button>
            {CATEGORIES.map((c) => {
              const on = selected.includes(c.key);
              const n = reports.filter((r) => r.category === c.key && r.status !== "resolved").length;
              return (
                <button
                  key={c.key}
                  onClick={() => toggle(c.key)}
                  className={`chip ${on ? "border-transparent text-white shadow" : "border-brand-900/10 bg-surface text-forest"}`}
                  style={on ? { background: c.color } : undefined}
                  aria-pressed={on}
                >
                  {c.emoji} {L.catShort(c.key)}
                  {n > 0 && <span className={`rounded-full px-1.5 text-xs ${on ? "bg-white/25" : "bg-brand-50"}`}>{n}</span>}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-sm text-forest/70">
            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
            {t("map.showFixed")}
          </label>
        </div>
        <div className="flex-1 space-y-2.5 p-4 pt-2 md:overflow-y-auto">
          {selectedId && <Selected id={selectedId} onClose={() => setSelectedId(null)} />}
          {isLoading && !data ? (
            <p className="text-sm text-forest/50">{t("c.loading")}</p>
          ) : sorted.length === 0 ? (
            <Empty title={t("map.none")}>
              {t("map.noneD")}{" "}
              <Link className="font-semibold text-brand-700" href="/report/new">
                {t("nav.reportIssue")} →
              </Link>
            </Empty>
          ) : (
            sorted.filter((r) => r.id !== selectedId).map((r) => <ReportCard key={r.id} r={r} onHover={setHover} />)
          )}
        </div>
      </aside>

      <section className="relative order-1 m-3 h-[64dvh] overflow-hidden rounded-[2rem] bg-[#030712] shadow-lift md:order-2 md:ml-0 md:h-auto">
        <ReportsMap
          className="h-full w-full"
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM + 0.8}
          reports={reports}
          night={night}
          base={base}
          tilt={tilt}
          flyIn={flyIn}
          highlightId={hover}
          selectedId={selectedId}
          flyTarget={fly}
          onBoundsChange={onBounds}
          onSelect={setSelectedId}
          renderPopup={renderPopup}
        />
        {/* Controls */}
        <div className="absolute left-3 top-3 z-10 flex flex-col gap-2">
          <div className="flex overflow-hidden rounded-full bg-surface/95 p-1 shadow-lift backdrop-blur" role="group" aria-label="Base map">
            <button onClick={() => setBase("streets")} className={`btn px-3 py-1.5 ${base === "streets" ? "bg-deep text-white" : "text-forest/70"}`}>
              <Layers size={15} /> {t("map.streets")}
            </button>
            <button onClick={() => setBase("satellite")} className={`btn px-3 py-1.5 ${base === "satellite" ? "bg-deep text-white" : "text-forest/70"}`}>
              <Satellite size={15} /> {t("map.satellite")}
            </button>
          </div>
          <div className="flex gap-2">
            <button onClick={locate} className="btn-outline shadow-lift" title={t("map.locate")}>
              <LocateFixed size={16} className="text-brand-600" />
            </button>
            <button onClick={() => setTilt((x) => !x)} className="btn-outline shadow-lift" title={tilt ? t("map.flat") : t("map.tilt")}>
              {tilt ? <Square size={16} /> : <Box size={16} />}
            </button>
            <button
              onClick={() => setNightOverride(!night)}
              className={`btn shadow-lift ${night ? "bg-amber-300 text-deep" : "bg-indigo-950 text-white"}`}
              title={night ? t("map.day") : t("map.night")}
            >
              {night ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        {night && (
          <div className="absolute bottom-4 left-3 z-10 max-w-[60%] animate-rise rounded-2xl bg-deep/90 p-3 text-xs text-white shadow-lift backdrop-blur sm:max-w-72">
            <p className="font-bold text-amber-300">🌙 {t("map.night")}</p>
            <p className="mt-1 leading-relaxed">{t("map.nightHint")}</p>
          </div>
        )}
        {locErr && <div className="absolute left-3 top-28 z-10 rounded-2xl bg-surface px-3 py-2 text-xs text-rose-600 shadow">{locErr}</div>}
        <Link href={`/report/new?lat=${center[0].toFixed(5)}&lng=${center[1].toFixed(5)}`} className="btn-primary absolute right-3 top-3 z-10 px-5 py-2.5 shadow-lift">
          <Plus size={18} /> {t("map.reportHere")}
        </Link>
      </section>
    </div>
  );
}
