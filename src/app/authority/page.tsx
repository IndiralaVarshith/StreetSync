"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { AlertOctagon, Building2, CheckCircle2, Hammer, Inbox, Mail, Plus, Trash2 } from "lucide-react";
import PhotoInput from "@/components/PhotoInput";
import { CategoryIcon, Empty, ErrorText, LoginPrompt, PageHeader, SeverityBadge, StateBadge } from "@/components/ui";
import { CATEGORIES, CATEGORY_MAP, type Category } from "@/lib/categories";
import { api, fetcher, photoUrl, useMe } from "@/lib/client";
import { labels, useI18n } from "@/lib/i18n";
import type { Report } from "@/lib/types";

type QueueItem = Report & { dueAt: number; overdue: boolean; urgency: number };
type Queue = {
  reports: QueueItem[];
  categories: Category[];
  departments: { id: string; name: string; categories: string[] }[];
  isAdmin: boolean;
  counts: { todo: number; doing: number; overdue: number; done30: number };
};
type Dept = { id: string; name: string; email: string; phone: string; source: string; notify: boolean; categories: Category[] };

export default function AuthorityPage() {
  const { me, loading } = useMe();
  const { t } = useI18n();
  if (loading) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  if (!me)
    return (
      <div className="mx-auto max-w-lg p-4 pt-10">
        <LoginPrompt next="/authority" />
      </div>
    );
  if (me.role === "user")
    return (
      <div className="mx-auto max-w-lg p-4 pt-10">
        <div className="card p-8 text-center">
          <div className="text-5xl">🏛️</div>
          <p className="mt-3 text-lg font-bold">{t("au.notOfficial")}</p>
          <p className="mt-1 text-sm text-forest/60">{t("au.notOfficialD")}</p>
        </div>
      </div>
    );
  return <Dashboard />;
}

function Dashboard() {
  const { t, timeAgo, duration } = useI18n();
  const L = labels(t);
  const { data, mutate } = useSWR<Queue>("/api/authority", fetcher, { refreshInterval: 30000 });
  const [filter, setFilter] = useState<"all" | "overdue" | "open" | "in_progress" | Category>("all");
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!data) return <div className="p-8 text-sm text-forest/50">{t("c.loading")}</div>;
  const now = Date.now();

  const list = data.reports.filter((r) =>
    filter === "all" ? true : filter === "overdue" ? r.overdue : filter === "open" || filter === "in_progress" ? r.status === filter : r.category === filter,
  );

  async function act(r: QueueItem, kind: "in_progress" | "resolved" | "comment") {
    setBusy(true);
    setErr("");
    try {
      await api(`/api/reports/${r.id}/updates`, "POST", { kind, message: note, photoId: photo });
      setNote("");
      setPhoto(null);
      setActive(null);
      await mutate();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const tiles = [
    { k: "open" as const, label: t("au.todo"), n: data.counts.todo, Icon: Inbox, cls: "from-rose-50 text-rose-700" },
    { k: "in_progress" as const, label: t("au.doing"), n: data.counts.doing, Icon: Hammer, cls: "from-sky-50 text-sky-700" },
    { k: "overdue" as const, label: t("au.overdue"), n: data.counts.overdue, Icon: AlertOctagon, cls: "from-orange-50 text-orange-700" },
    { k: "all" as const, label: t("au.done30"), n: data.counts.done30, Icon: CheckCircle2, cls: "from-brand-50 text-brand-700" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 pb-10">
      <PageHeader emoji="🏛️" title={t("au.title")} sub={t("au.sub")}>
        <div className="flex flex-wrap gap-1.5">
          {data.isAdmin ? (
            <span className="chip border-deep/10 bg-deep text-white">
              <Building2 size={14} /> Admin · all departments
            </span>
          ) : (
            data.departments.map((d) => (
              <span key={d.id} className="chip border-brand-200 bg-brand-50 text-brand-800">
                <Building2 size={14} /> {d.name}
              </span>
            ))
          )}
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(({ k, label, n, Icon, cls }) => (
          <button
            key={label}
            onClick={() => setFilter(k)}
            className={`card bg-gradient-to-br to-surface p-4 text-left transition hover:-translate-y-0.5 ${cls} ${filter === k ? "ring-2 ring-brand-400" : ""}`}
          >
            <Icon size={22} />
            <div className="mt-2 text-3xl font-extrabold">{n}</div>
            <div className="text-sm font-semibold text-forest/70">{label}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setFilter("all")} className={`chip ${filter === "all" ? "border-deep bg-deep text-white" : "border-brand-900/10 bg-surface"}`}>
          {t("au.all")}
        </button>
        {data.categories.map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className={`chip ${filter === c ? "border-transparent text-white" : "border-brand-900/10 bg-surface"}`}
            style={filter === c ? { background: CATEGORY_MAP[c].color } : undefined}
          >
            {CATEGORY_MAP[c].emoji} {L.catShort(c)}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty title={t("au.empty")} emoji="🌳" />
      ) : (
        <ul className="space-y-3">
          {list.map((r, i) => {
            const open = active === r.id;
            const left = r.dueAt - now;
            return (
              <li key={r.id} className={`card overflow-hidden ${r.overdue ? "ring-2 ring-orange-300" : ""}`}>
                <div className="flex flex-wrap items-center gap-4 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-deep text-sm font-extrabold text-white" title={t("au.urgency")}>
                    #{i + 1}
                  </span>
                  {r.photoId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photoUrl(r.photoId)} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
                  ) : (
                    <CategoryIcon category={r.category} size={64} />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link href={`/reports/${r.id}`} className="font-bold hover:text-brand-700">
                      {r.title}
                    </Link>
                    <p className="text-xs text-forest/60">
                      {CATEGORY_MAP[r.category].emoji} {L.sub(r.subtype)} · 📍 {r.address || r.locality || `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <StateBadge state={r.state} />
                      <SeverityBadge severity={r.severity} />
                      <span className="text-forest/60">👥 {t("c.confirmed", { n: r.confirms })} · ▲ {r.upvotes}</span>
                      <span className="text-forest/60">🕒 {timeAgo(r.createdAt)}</span>
                      <span className={`rounded-full px-2 py-0.5 font-bold ${r.overdue ? "bg-orange-100 text-orange-800" : "bg-brand-50 text-brand-800"}`}>
                        ⏱ {r.overdue ? t("rd.overdue", { t: duration(-left) }) : t("rd.dueIn", { t: duration(left) })}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <a className="btn-ghost" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`}>
                      🧭
                    </a>
                    <button className="btn-outline" onClick={() => setActive(open ? null : r.id)}>
                      {t("au.reply")}
                    </button>
                    {r.status === "open" && (
                      <button className="btn-outline" disabled={busy} onClick={() => act(r, "in_progress")}>
                        <Hammer size={15} /> {t("au.start")}
                      </button>
                    )}
                    <button className="btn-primary" onClick={() => setActive(r.id)}>
                      <CheckCircle2 size={15} /> {t("au.fix")}
                    </button>
                  </div>
                </div>
                {open && (
                  <div className="space-y-2 border-t border-brand-900/5 bg-brand-50/40 p-4">
                    <textarea className="input min-h-20" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("au.replyPh")} />
                    <div className="flex flex-wrap items-center gap-2">
                      <PhotoInput value={photo} onChange={setPhoto} label={t("rd.afterPhoto")} />
                      <button className="btn-outline" disabled={busy || !note.trim()} onClick={() => act(r, "comment")}>
                        {t("au.send")}
                      </button>
                      <button className="btn-primary" disabled={busy} onClick={() => act(r, "resolved")}>
                        <CheckCircle2 size={15} /> {t("au.fix")}
                      </button>
                    </div>
                    {CATEGORY_MAP[r.category].resolveNeedsPhoto && <p className="text-xs text-forest/60">📸 {t("rd.afterNeeded")}</p>}
                    <ErrorText>{err}</ErrorText>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {data.isAdmin && <Departments />}
    </div>
  );
}

/** Admin-only: link issue types to the real departments that should be alerted. */
function Departments() {
  const { t } = useI18n();
  const L = labels(t);
  const { data, mutate } = useSWR<{ departments: Dept[] }>("/api/departments", fetcher);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cats, setCats] = useState<Category[]>([]);
  const [err, setErr] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api("/api/departments", "POST", { name, email, phone, categories: cats });
      setName("");
      setEmail("");
      setPhone("");
      setCats([]);
      await mutate();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <Mail size={20} className="text-brand-600" /> Departments & email alerts
        </h2>
        <p className="text-sm text-forest/60">
          Residents see each department&apos;s official phone and portal on every report. Turn on <b>email alerts</b> to have new reports emailed automatically. An official who signs up with that email and confirms it sees this dashboard for those issues.
        </p>
      </div>
      <ul className="divide-y divide-brand-900/5">
        {(data?.departments ?? []).map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
            <Building2 size={18} className="text-forest/50" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{d.name}</p>
              <p className="text-xs text-forest/60">{[d.phone && `☎ ${d.phone}`, d.email].filter(Boolean).join(" · ") || "No contact details"}</p>
              {d.source && d.source.startsWith("https://") && (
                <a href={d.source} target="_blank" rel="noopener noreferrer" className="text-[11px] text-sky-700 underline">
                  Verified source
                </a>
              )}
            </div>
            <label className={`flex items-center gap-1.5 text-xs font-semibold ${d.email ? "" : "opacity-40"}`} title={d.email ? "" : "No email address"}>
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-600"
                disabled={!d.email}
                checked={d.notify}
                onChange={async (e) => {
                  await api(`/api/departments/${d.id}`, "PATCH", { notify: e.target.checked });
                  await mutate();
                }}
              />
              Email alerts
            </label>
            <div className="flex flex-wrap gap-1">
              {d.categories.map((c) => (
                <span key={c} className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `${CATEGORY_MAP[c].color}22` }}>
                  {CATEGORY_MAP[c].emoji} {L.catShort(c)}
                </span>
              ))}
            </div>
            <button
              className="btn-ghost text-rose-600"
              title="Remove"
              onClick={async () => {
                if (confirm(`Remove ${d.name}? They will stop getting alerts.`)) {
                  await api(`/api/departments/${d.id}`, "DELETE");
                  await mutate();
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid gap-3 rounded-2xl bg-brand-50/50 p-4 md:grid-cols-[1fr_1fr]">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Department name, e.g. Ward 12 Sanitation" required />
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official email (optional)" />
        <input className="input md:col-span-2" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Helpline number (optional)" inputMode="tel" />
        <div className="flex flex-wrap gap-1.5 md:col-span-2">
          {CATEGORIES.map((c) => {
            const on = cats.includes(c.key);
            return (
              <button
                type="button"
                key={c.key}
                onClick={() => setCats((x) => (on ? x.filter((k) => k !== c.key) : [...x, c.key]))}
                className={`chip ${on ? "border-transparent text-white" : "border-brand-900/10 bg-surface"}`}
                style={on ? { background: c.color } : undefined}
              >
                {c.emoji} {L.catShort(c.key)}
              </button>
            );
          })}
        </div>
        <div className="md:col-span-2">
          <ErrorText>{err}</ErrorText>
          <button className="btn-primary mt-1" disabled={!cats.length}>
            <Plus size={16} /> Add department
          </button>
        </div>
      </form>
    </section>
  );
}
