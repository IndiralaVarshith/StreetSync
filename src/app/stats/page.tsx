"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { PageHeader } from "@/components/ui";
import { CATEGORY_MAP, type Category } from "@/lib/categories";
import { fetcher } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";

type Stats = {
  totals: { reports: number; open: number; resolved: number; users: number; helpers: number };
  byCategory: { category: Category; open: number; active: number; resolved30: number; medianFixHours: number | null; oldestOpenDays: number | null }[];
  localities: { name: string; open: number; resolved: number; fixRate: number }[];
  daily: { day: number; reported: number; resolved: number }[];
};

// Categorical slots 1 and 2 of the validated default palette.
const SERIES = { reported: "#2a78d6", resolved: "#eb6834" } as const;

function DailyChart({ daily }: { daily: Stats["daily"] }) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily.flatMap((d) => [d.reported, d.resolved]));
  const H = 170;
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(lang === "en" ? undefined : `${lang}-IN`, { day: "numeric", month: "short" });
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs font-semibold text-forest/70">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.reported }} /> {t("st.reported")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES.resolved }} /> {t("st.fixedS")}
        </span>
      </div>
      <div className="relative">
        <div className="flex items-end gap-1 border-b border-deep/10" style={{ height: H }} role="img" aria-label={t("st.trend")}>
          {daily.map((d, i) => (
            <div
              key={d.day}
              className={`flex h-full flex-1 items-end justify-center gap-[2px] rounded-t-lg px-0.5 ${hover === i ? "bg-brand-50" : ""}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              {(["reported", "resolved"] as const).map((k) => (
                <div key={k} className="w-full max-w-3 rounded-t" style={{ height: d[k] ? Math.max(3, (d[k] / max) * (H - 8)) : 0, background: SERIES[k] }} />
              ))}
            </div>
          ))}
        </div>
        {hover != null && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-2xl bg-surface px-3 py-2 text-xs shadow-lift"
            style={{ left: `${((hover + 0.5) / daily.length) * 100}%` }}
          >
            <p className="font-bold">{fmt(daily[hover].day)}</p>
            <p className="text-forest/70">
              {t("st.reported")}: {daily[hover].reported}
            </p>
            <p className="text-forest/70">
              {t("st.fixedS")}: {daily[hover].resolved}
            </p>
          </div>
        )}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-forest/45">
        <span>{fmt(daily[0].day)}</span>
        <span>{t("st.today")}</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-forest/55">{t("st.table")}</summary>
        <table className="mt-2 w-full text-left text-xs">
          <thead className="text-forest/55">
            <tr>
              <th className="py-1">{t("st.day")}</th>
              <th>{t("st.reported")}</th>
              <th>{t("st.fixedS")}</th>
            </tr>
          </thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.day} className="border-t border-deep/5">
                <td className="py-1">{fmt(d.day)}</td>
                <td>{d.reported}</td>
                <td>{d.resolved}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export default function StatsPage() {
  const { t, duration } = useI18n();
  const L = labels(t);
  const { data } = useSWR<Stats>("/api/stats", fetcher, { refreshInterval: 60000 });
  if (!data) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  const { totals } = data;
  const outOf10 = totals.reports ? Math.round((totals.resolved / totals.reports) * 10) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 pb-10">
      <PageHeader emoji="📈" title={t("st.title")} sub={t("st.sub")} />

      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.4fr]">
        <div className="card bg-gradient-to-br from-rose-50 to-surface p-5">
          <div className="text-3xl">🚧</div>
          <div className="mt-1 text-4xl font-extrabold text-rose-600">{totals.open}</div>
          <div className="text-sm font-semibold text-forest/70">{t("st.open")}</div>
        </div>
        <div className="card bg-gradient-to-br from-brand-50 to-surface p-5">
          <div className="text-3xl">✅</div>
          <div className="mt-1 text-4xl font-extrabold text-brand-700">{totals.resolved}</div>
          <div className="text-sm font-semibold text-forest/70">{t("st.fixed")}</div>
        </div>
        <div className="card p-5">
          <p className="text-sm font-bold text-forest/80">{t("st.rate", { n: outOf10 })}</p>
          {/* 10 little houses: green = fixed. Readable without any numbers. */}
          <div className="mt-3 flex flex-wrap gap-1.5" role="img" aria-label={t("st.rate", { n: outOf10 })}>
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className={`grid h-9 w-9 place-items-center rounded-xl text-lg ${i < outOf10 ? "bg-brand-100" : "bg-rose-50 grayscale"}`}>
                {i < outOf10 ? "🌳" : "🚧"}
              </span>
            ))}
          </div>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {data.byCategory.map((c) => {
          const info = CATEGORY_MAP[c.category];
          const total = c.open + c.resolved30;
          const pct = total ? Math.round((c.resolved30 / total) * 100) : 100;
          return (
            <Link key={c.category} href={c.category === "power" ? "/outages" : `/map?category=${c.category}`} className="card p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-center gap-2">
                <span className="grid h-11 w-11 place-items-center rounded-2xl text-2xl" style={{ background: `${info.color}22` }}>
                  {info.emoji}
                </span>
                <span className="font-extrabold leading-tight">{L.catShort(c.category)}</span>
              </div>
              <div className="mt-3 flex items-baseline gap-3 text-sm">
                <span className="font-bold text-rose-600">{t("st.waitingN", { n: c.open })}</span>
                <span className="font-bold text-brand-700">{t("st.fixedN", { n: c.resolved30 })}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-rose-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-3 text-xs font-semibold text-forest/65">
                ⏱ {c.medianFixHours == null ? t("st.noData") : t("st.usually", { t: duration(c.medianFixHours * 3600_000) })}
              </p>
              {c.oldestOpenDays != null && c.oldestOpenDays > 0 && (
                <p className="mt-1 text-xs text-forest/50">🕰 {t("st.oldest", { t: duration(c.oldestOpenDays * 86400_000) })}</p>
              )}
            </Link>
          );
        })}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 font-extrabold">{t("st.trend")}</h2>
          <DailyChart daily={data.daily} />
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-extrabold">{t("st.areas")}</h2>
          <ul className="space-y-3">
            {data.localities.map((l) => (
              <li key={l.name} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span className="truncate font-bold">📍 {l.name}</span>
                  <span className="shrink-0 text-forest/65">
                    <b className="text-rose-600">{l.open}</b> {t("home.waiting")} · <b className="text-brand-700">{l.resolved}</b> {t("home.fixed")}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-rose-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round(l.fixRate * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
