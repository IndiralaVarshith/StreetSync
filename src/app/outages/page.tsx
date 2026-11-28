"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Check, Zap } from "lucide-react";
import { Empty, ErrorText, PageHeader, StateBadge } from "@/components/ui";
import { api, fetcher, getPosition, reverseGeocode, useMe } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import type { Report } from "@/lib/types";

export default function OutagesPage() {
  const router = useRouter();
  const { me } = useMe();
  const { t, timeAgo, duration } = useI18n();
  const L = labels(t);
  const { data, mutate } = useSWR<{ reports: Report[] }>("/api/reports?category=power&resolvedDays=1", fetcher, { refreshInterval: 15000 });
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const tm = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(tm);
  }, []);

  const { live, restored } = useMemo(() => {
    const all = data?.reports ?? [];
    return {
      live: all.filter((r) => r.status !== "resolved").sort((a, b) => b.confirms - a.confirms || a.createdAt - b.createdAt),
      restored: all.filter((r) => r.status === "resolved").sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0)),
    };
  }, [data]);

  function needLogin() {
    if (!me) {
      router.push("/login?next=/outages");
      return true;
    }
    return false;
  }

  /** One tap: join a nearby outage if there is one, otherwise start a new one. */
  async function myPowerIsOut() {
    if (needLogin()) return;
    setErr("");
    setBusy("quick");
    try {
      const [lat, lng] = await getPosition();
      const near = await fetcher(`/api/reports/nearby?lat=${lat}&lng=${lng}&category=power&radius=500`);
      const existing: Report | undefined = near.reports[0];
      if (existing) {
        if (existing.userId !== me!.id) await api(`/api/reports/${existing.id}/vote`, "POST", { kind: "confirm", on: true });
        router.push(`/reports/${existing.id}`);
        return;
      }
      const g = await reverseGeocode(lat, lng);
      const { report } = await api<{ report: Report }>("/api/reports", "POST", {
        category: "power",
        subtype: "outage",
        title: g?.locality ? `${L.sub("outage")} · ${g.locality}` : L.sub("outage"),
        lat,
        lng,
        address: g?.address ?? "",
        locality: g?.locality ?? "",
        severity: 2,
      });
      router.push(`/reports/${report.id}?new=1`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  }

  async function vote(r: Report, kind: "confirm" | "restored") {
    if (needLogin()) return;
    setErr("");
    setBusy(r.id + kind);
    try {
      await api(`/api/reports/${r.id}/vote`, "POST", { kind, on: true });
      await mutate();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const homes = live.reduce((s, r) => s + r.confirms + 1, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 pb-10">
      <PageHeader emoji="⚡" title={t("po.title")} sub={t("po.sub")} />

      <button
        onClick={myPowerIsOut}
        disabled={busy === "quick"}
        className="group relative w-full overflow-hidden rounded-[2rem] bg-gradient-to-br from-rose-500 to-red-700 p-6 text-left text-white shadow-lift transition active:scale-[0.99]"
      >
        <span className="absolute -right-6 -top-6 text-[9rem] opacity-15 transition group-hover:rotate-12">⚡</span>
        <span className="relative flex items-center gap-4">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/20 ring-4 ring-surface/30">
            <Zap size={32} />
          </span>
          <span>
            <span className="block text-2xl font-extrabold">{busy === "quick" ? t("po.checking") : t("po.myOut")}</span>
            <span className="text-sm text-white/80">{t("po.noneD")}</span>
          </span>
        </span>
      </button>
      <ErrorText>{err}</ErrorText>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          [live.length, t("po.areas"), "text-rose-600", "🔌"],
          [homes, t("po.homes"), "text-forest", "🏠"],
          [restored.length, t("po.restored"), "text-brand-600", "💡"],
        ].map(([n, l, cls, e]) => (
          <div key={l as string} className="card p-4">
            <div className="text-2xl">{e}</div>
            <p className={`text-3xl font-extrabold ${cls}`}>{n}</p>
            <p className="text-xs font-semibold text-forest/60">{l}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">{t("po.now")}</h2>
        {!data ? (
          <p className="text-sm text-forest/50">{t("c.loading")}</p>
        ) : live.length === 0 ? (
          <Empty title={t("po.none")} emoji="💡" />
        ) : (
          live.map((r) => (
            <div key={r.id} className={`card flex flex-wrap items-center gap-4 p-4 ${r.state === "stale" ? "opacity-70" : ""}`}>
              <div className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rose-50 text-2xl">
                🔌
                <span className="absolute -right-1 -top-1 h-3.5 w-3.5 animate-ping rounded-full bg-rose-500" />
                <span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-rose-500" />
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/reports/${r.id}`} className="font-bold hover:text-brand-700">
                  {r.title}
                </Link>
                <p className="text-xs text-forest/55">
                  {L.sub(r.subtype)}
                  {r.locality ? ` · ${r.locality}` : ""}
                  {r.feeder ? ` · ${r.feeder}` : ""}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <StateBadge state={r.state} />
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 font-bold text-rose-700">⏱ {t("po.outFor", { d: duration(now - r.createdAt) })}</span>
                  <span className="font-semibold text-forest/70">🏠 {r.confirms + 1}</span>
                  {r.restoredVotes > 0 && <span className="font-semibold text-brand-700">💡 {r.restoredVotes}</span>}
                </div>
              </div>
              <div className="flex gap-2">
                <button className="btn-outline" disabled={!!busy || r.userId === me?.id} onClick={() => vote(r, "confirm")}>
                  <Zap size={15} /> {t("po.mineToo")}
                </button>
                <button className="btn-primary" disabled={!!busy} onClick={() => vote(r, "restored")}>
                  <Check size={15} /> {t("po.back")}
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {restored.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-extrabold">💡 {t("po.backList")}</h2>
          {restored.map((r) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="card flex items-center justify-between gap-3 p-3 text-sm hover:shadow-lift">
              <span className="min-w-0 truncate font-semibold">✅ {r.title}</span>
              <span className="shrink-0 text-xs text-forest/55">
                {t("po.lasted", { d: duration((r.resolvedAt ?? now) - r.createdAt) })} · {timeAgo(r.resolvedAt ?? now)}
              </span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
