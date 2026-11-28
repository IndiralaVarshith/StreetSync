"use client";

import Link from "next/link";
import { CheckCircle2, Clock, Hammer, HelpCircle, AlertTriangle } from "lucide-react";
import { CATEGORY_MAP, type DerivedState } from "@/lib/categories";
import { labels, useI18n } from "@/lib/i18n";
import type { Helper, Report } from "@/lib/types";

export const AVAIL: Record<Helper["availability"], string> = {
  available: "bg-brand-500",
  busy: "bg-amber-400",
  unavailable: "bg-gray-300",
};

const STATE_STYLE: Record<DerivedState, { cls: string; Icon: typeof Clock }> = {
  active: { cls: "bg-rose-50 text-rose-700 ring-rose-200", Icon: AlertTriangle },
  stale: { cls: "bg-stone-100 text-stone-600 ring-stone-200", Icon: Clock },
  disputed: { cls: "bg-amber-50 text-amber-800 ring-amber-200", Icon: HelpCircle },
  in_progress: { cls: "bg-sky-50 text-sky-800 ring-sky-200", Icon: Hammer },
  resolved: { cls: "bg-brand-50 text-brand-800 ring-brand-200", Icon: CheckCircle2 },
};

export function StateBadge({ state, big }: { state: DerivedState; big?: boolean }) {
  const { t } = useI18n();
  const { cls, Icon } = STATE_STYLE[state];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full font-semibold ring-1 ${cls} ${big ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"}`}>
      <Icon size={big ? 15 : 12} /> {labels(t).state(state)}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: number }) {
  const { t } = useI18n();
  const cls = ["", "bg-stone-100 text-stone-700", "bg-orange-100 text-orange-800", "bg-rose-600 text-white"][severity];
  if (!cls) return null;
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      {severity === 3 ? "⚠ " : ""}
      {labels(t).sev(severity)}
    </span>
  );
}

export function CategoryIcon({ category, size = 40 }: { category: Report["category"]; size?: number }) {
  const c = CATEGORY_MAP[category];
  return (
    <span
      className="grid shrink-0 place-items-center rounded-2xl"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${c.color}26, ${c.color}10)`, fontSize: size * 0.5 }}
      aria-hidden
    >
      {c.emoji}
    </span>
  );
}

export function ReportCard({ r, onHover }: { r: Report; onHover?: (id: string | null) => void }) {
  const { t, timeAgo } = useI18n();
  const L = labels(t);
  return (
    <Link
      href={`/reports/${r.id}`}
      onMouseEnter={() => onHover?.(r.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`group flex gap-3 rounded-3xl border border-white/70 bg-surface/90 p-3.5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift ${
        r.state === "stale" || r.state === "disputed" ? "opacity-70" : ""
      }`}
    >
      {r.photoId ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/photos/${r.photoId}`} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
      ) : (
        <CategoryIcon category={r.category} size={56} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 font-bold leading-snug text-forest group-hover:text-brand-700">{r.title}</p>
          <StateBadge state={r.state} />
        </div>
        <p className="mt-0.5 truncate text-xs font-medium" style={{ color: CATEGORY_MAP[r.category].color }}>
          {CATEGORY_MAP[r.category].emoji} {L.sub(r.subtype)}
          {r.locality ? <span className="text-forest/50"> · {r.locality}</span> : null}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-forest/55">
          <span>🕒 {timeAgo(r.createdAt)}</span>
          {r.distance != null && <span>📍 {t("c.away", { n: r.distance })}</span>}
          <span>👥 {t("c.confirmed", { n: r.confirms })}</span>
        </p>
      </div>
    </Link>
  );
}

export function Empty({ title, children, emoji = "🌿" }: { title: string; children?: React.ReactNode; emoji?: string }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-brand-200 bg-surface/60 p-8 text-center">
      <div className="text-4xl">{emoji}</div>
      <p className="mt-2 font-bold text-forest">{title}</p>
      {children && <div className="mt-1 text-sm text-forest/60">{children}</div>}
    </div>
  );
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{children}</p>;
}

export function LoginPrompt({ next }: { next: string }) {
  const { t } = useI18n();
  return (
    <div className="card p-8 text-center">
      <div className="text-5xl">🔐</div>
      <p className="mt-3 text-lg font-bold">{t("login.needed")}</p>
      <p className="mt-1 text-sm text-forest/60">{t("login.why")}</p>
      <div className="mt-5 flex justify-center gap-2">
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-primary">
          {t("login.btn")}
        </Link>
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="btn-outline">
          {t("login.create")}
        </Link>
      </div>
    </div>
  );
}

export function PageHeader({ emoji, title, sub, children }: { emoji: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-3xl bg-gradient-to-br from-brand-100 to-surface text-3xl shadow-soft">
          {emoji}
        </span>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-forest sm:text-3xl">{title}</h1>
          {sub && <p className="mt-0.5 max-w-2xl text-sm text-forest/60">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}
