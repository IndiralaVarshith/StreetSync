"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Building2, LocateFixed, Send } from "lucide-react";
import { LocationPicker } from "@/components/map";
import PhotoInput from "@/components/PhotoInput";
import { ErrorText, LoginPrompt } from "@/components/ui";
import { CATEGORIES, CATEGORY_MAP, type Category } from "@/lib/categories";
import { api, DEFAULT_CENTER, fetcher, getPosition, reverseGeocode, useMe } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import { rememberLocation } from "@/lib/theme";
import type { Report } from "@/lib/types";

export default function NewReportPage() {
  return (
    <Suspense>
      <NewReport />
    </Suspense>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-[#0c6e40] text-sm font-extrabold text-white">{n}</span>
        <div>
          <p className="font-extrabold">{title}</p>
          {hint && <p className="text-xs text-forest/55">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function NewReport() {
  const router = useRouter();
  const params = useSearchParams();
  const { me, loading } = useMe();
  const { t } = useI18n();
  const L = labels(t);

  const initial: [number, number] = useMemo(() => {
    const lat = Number(params.get("lat"));
    const lng = Number(params.get("lng"));
    return lat && lng ? [lat, lng] : DEFAULT_CENTER;
  }, [params]);

  const [category, setCategory] = useState<Category | null>((params.get("category") as Category) || null);
  const [subtype, setSubtype] = useState("");
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState(2);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [pos, setPos] = useState<[number, number]>(initial);
  const [fly, setFly] = useState<[number, number] | null>(null);
  const [address, setAddress] = useState("");
  const [locality, setLocality] = useState("");
  const [feeder, setFeeder] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [pickBase, setPickBase] = useState<"streets" | "satellite">("streets");

  const cat = category ? CATEGORY_MAP[category] : null;
  const { data: depts } = useSWR<{ departments: { name: string; categories: string[] }[] }>("/api/departments", fetcher);
  const alertNames = category ? (depts?.departments ?? []).filter((d) => d.categories.includes(category)).map((d) => d.name) : [];

  // Suggest a title (in the chosen language) until the user writes their own.
  useEffect(() => {
    if (!titleTouched && cat && subtype) {
      const s = L.sub(subtype);
      setTitle(locality ? `${s} · ${locality}` : s);
    }
  }, [cat, subtype, locality, titleTouched, L]);

  // Address lookup (debounced to respect the free Nominatim limit).
  useEffect(() => {
    const tm = setTimeout(async () => {
      const g = await reverseGeocode(pos[0], pos[1]);
      if (g) {
        setAddress(g.address);
        setLocality(g.locality);
      }
    }, 900);
    return () => clearTimeout(tm);
  }, [pos]);

  const dupKey = category
    ? `/api/reports/nearby?lat=${pos[0].toFixed(5)}&lng=${pos[1].toFixed(5)}&category=${category}&radius=${category === "power" ? 400 : 80}`
    : null;
  const { data: dup } = useSWR<{ reports: Report[] }>(dupKey, fetcher);

  async function useGps() {
    setLocBusy(true);
    setErr("");
    try {
      const p = await getPosition();
      rememberLocation(p);
      setPos(p);
      setFly(p);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLocBusy(false);
    }
  }

  async function confirmExisting(r: Report) {
    setBusy(true);
    try {
      if (r.userId !== me?.id) await api(`/api/reports/${r.id}/vote`, "POST", { kind: "confirm", on: true });
      router.push(`/reports/${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!category || !subtype) return setErr(t("rf.what"));
    setBusy(true);
    setErr("");
    try {
      const { report } = await api<{ report: Report }>("/api/reports", "POST", {
        category,
        subtype,
        title,
        description,
        severity,
        photoId,
        lat: pos[0],
        lng: pos[1],
        address,
        locality,
        feeder: feeder || null,
      });
      router.push(`/reports/${report.id}?new=1`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (loading) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  if (!me)
    return (
      <div className="mx-auto max-w-lg p-4 pt-10">
        <LoginPrompt next={`/report/new?${params}`} />
      </div>
    );

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-4 p-4 pb-10">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">📣 {t("rf.title")}</h1>
        <p className="mt-1 text-forest/60">{t("rf.sub")}</p>
      </div>

      <Step n={1} title={t("rf.what")}>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {CATEGORIES.map((c) => {
            const on = category === c.key;
            return (
              <button
                type="button"
                key={c.key}
                onClick={() => {
                  setCategory(c.key);
                  setSubtype("");
                }}
                className={`flex flex-col items-center gap-1.5 rounded-3xl border-2 p-4 text-center transition hover:-translate-y-0.5 ${
                  on ? "text-white shadow-lift" : "border-transparent bg-surface shadow-soft"
                }`}
                style={on ? { background: c.color, borderColor: c.color } : undefined}
              >
                <span className="text-4xl">{c.emoji}</span>
                <span className="text-sm font-bold leading-tight">{L.catShort(c.key)}</span>
              </button>
            );
          })}
        </div>
        {cat && (
          <div className="flex animate-rise flex-wrap gap-2 pt-1">
            {cat.subtypes.map((s) => (
              <button
                type="button"
                key={s.key}
                onClick={() => setSubtype(s.key)}
                className={`chip ${subtype === s.key ? "border-transparent text-white" : "border-brand-900/10 bg-surface"}`}
                style={subtype === s.key ? { background: cat.color } : undefined}
              >
                {L.sub(s.key)}
              </button>
            ))}
          </div>
        )}
        {alertNames.length > 0 && (
          <p className="flex items-center gap-2 rounded-2xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
            <Building2 size={16} /> {t("rf.alerts", { dept: alertNames.join(", ") })}
          </p>
        )}
      </Step>

      <Step n={2} title={t("rf.where")} hint={t("rf.whereHint")}>
        <div className="relative h-80 overflow-hidden rounded-3xl">
          <LocationPicker className="h-full w-full" value={pos} onChange={setPos} flyTarget={fly} others={dup?.reports ?? []} base={pickBase} />
          <div className="absolute right-3 top-3 z-10 flex rounded-full bg-surface/95 p-0.5 text-xs shadow-lift">
            {(["streets", "satellite"] as const).map((b) => (
              <button type="button" key={b} onClick={() => setPickBase(b)} className={`rounded-full px-3 py-1.5 font-semibold ${pickBase === b ? "bg-deep text-white" : "text-forest/70"}`}>
                {t(b === "satellite" ? "map.satellite" : "map.streets")}
              </button>
            ))}
          </div>
          <button type="button" onClick={useGps} className="btn-primary absolute left-3 top-3 z-10 shadow-lift" disabled={locBusy}>
            <LocateFixed size={16} /> {locBusy ? t("rf.locating") : t("rf.useLocation")}
          </button>
        </div>
        <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t("rf.address")} aria-label={t("rf.address")} />
      </Step>

      {dup && dup.reports.length > 0 && (
        <section className="animate-rise rounded-3xl border-2 border-amber-300 bg-amber-50 p-5">
          <p className="text-lg font-extrabold text-amber-900">👀 {t("rf.dupTitle")}</p>
          <p className="text-sm text-amber-800">{t("rf.dupHint")}</p>
          <ul className="mt-3 space-y-2">
            {dup.reports.slice(0, 3).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-bold">{r.title}</span>
                  <span className="text-xs text-forest/60">
                    📍 {t("c.away", { n: r.distance ?? 0 })} · 👥 {t("c.confirmed", { n: r.confirms })}
                  </span>
                </span>
                <button type="button" className="btn-primary shrink-0" disabled={busy} onClick={() => confirmExisting(r)}>
                  {category === "power" ? t("rf.mineToo") : t("rf.same")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Step n={3} title={t("rf.details")}>
        <div>
          <label className="label" htmlFor="title">{t("rf.titleLabel")}</label>
          <input
            id="title"
            className="input"
            value={title}
            maxLength={100}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleTouched(true);
            }}
            placeholder={t("rf.titlePh")}
          />
        </div>
        <div>
          <label className="label" htmlFor="desc">{t("rf.desc")}</label>
          <textarea id="desc" className="input min-h-24" value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
        </div>
        {category === "power" && (
          <div>
            <label className="label" htmlFor="feeder">{t("rf.feeder")}</label>
            <input id="feeder" className="input" value={feeder} onChange={(e) => setFeeder(e.target.value)} maxLength={60} />
          </div>
        )}
        <div>
          <p className="label">{t("rf.how")}</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              [1, "🙂", "border-stone-300 bg-stone-50"],
              [2, "😟", "border-orange-300 bg-orange-50"],
              [3, "🚨", "border-rose-400 bg-rose-50"],
            ].map(([v, e, cls]) => (
              <button
                type="button"
                key={v as number}
                onClick={() => setSeverity(v as number)}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-sm font-bold transition ${
                  severity === v ? `${cls} shadow-soft` : "border-transparent bg-surface"
                }`}
              >
                <span className="text-2xl">{e}</span>
                {L.sev(v as number)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="label">📸 {t("rf.photo")}</p>
          <PhotoInput value={photoId} onChange={setPhotoId} />
        </div>
      </Step>

      <ErrorText>{err}</ErrorText>
      <button type="submit" className="btn-primary w-full py-4 text-lg" disabled={busy || !category || !subtype || title.trim().length < 4}>
        <Send size={20} /> {busy ? t("rf.sending") : t("rf.send")}
      </button>
    </form>
  );
}
